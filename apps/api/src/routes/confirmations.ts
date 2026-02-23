import { Elysia, t } from 'elysia';
import { eq, count, and, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  confirmations,
  allocations,
  deliveryOrders,
  plants,
  distributors,
  organizations,
  vehicles,
} from '@wmt/db';
import { UserRole } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { createOrGroupTrip } from '../services/trip';
import { logger } from '../lib/logger';

export const confirmationRoutes = new Elysia({ prefix: '/confirmations' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions: any[] = [];

      // Vendor planner can only see their org's allocations
      if (user.role === UserRole.TRANSPORTER_MANAGER && user.organizationId) {
        conditions.push(eq(allocations.transporterOrgId, user.organizationId));
      }

      // Category filter
      if (query.category) {
        conditions.push(eq(deliveryOrders.category, query.category));
      }

      // Status filter on allocation
      if (query.status) {
        conditions.push(eq(allocations.status, query.status));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select({
            allocationId: allocations.id,
            allocationStatus: allocations.status,
            allocationDate: allocations.allocationDate,
            allocationBatch: allocations.allocationBatch,
            doNumber: deliveryOrders.doNumber,
            doId: deliveryOrders.id,
            category: deliveryOrders.category,
            incoterms: deliveryOrders.incoterms,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            pieceCount: deliveryOrders.pieceCount,
            shipToParty: deliveryOrders.shipToParty,
            plantName: plants.name,
            plantCode: plants.code,
            distributorName: distributors.name,
            distributorCode: distributors.distributorCode,
            transporterOrgId: allocations.transporterOrgId,
            // Confirmation details (nullable)
            confirmationId: confirmations.id,
            confirmationStatus: confirmations.status,
            vehiclePlate: confirmations.vehiclePlate,
            pickupDate: confirmations.pickupDate,
            pickupTime: confirmations.pickupTime,
            etaMdc: confirmations.etaMdc,
            exception: confirmations.exception,
            closingDate: confirmations.closingDate,
            etdVessel: confirmations.etdVessel,
          })
          .from(allocations)
          .leftJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(confirmations, eq(confirmations.allocationId, allocations.id))
          .where(whereClause)
          .orderBy(getSortOrder(allocations.createdAt, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(allocations)
          .leftJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .where(whereClause),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        category: t.Optional(t.String()),
        status: t.Optional(t.String()),
      }),
    }
  )
  .post(
    '/',
    async ({ body, user, set }) => {
      // Verify allocation exists and belongs to user's org
      const allocation = await db.query.allocations.findFirst({
        where: eq(allocations.id, body.allocationId),
      });

      if (!allocation) {
        set.status = 404;
        return { error: 'Allocation not found' };
      }

      // Verify the vendor planner belongs to the allocation's transporter org
      if (user.organizationId !== allocation.transporterOrgId) {
        set.status = 403;
        return { error: 'You can only confirm allocations assigned to your organization' };
      }

      if (allocation.status !== 'pending') {
        set.status = 400;
        return { error: `Allocation is already ${allocation.status}` };
      }

      // Validate confirmed status requires vehicle + pickup info
      if (body.status === 'confirmed') {
        if (!body.vehiclePlate || !body.pickupDate || !body.pickupTime) {
          set.status = 400;
          return { error: 'Vehicle plate, pickup date and time are required when confirming' };
        }
      }

      // Resolve vehicleId from plate if confirming
      let vehicleId: string | null = null;
      if (body.status === 'confirmed' && body.vehiclePlate) {
        const vehicle = await db.query.vehicles.findFirst({
          where: eq(vehicles.plateNumber, body.vehiclePlate),
        });
        if (vehicle) {
          vehicleId = vehicle.id;
        }
      }

      // Create confirmation
      const [confirmation] = await db
        .insert(confirmations)
        .values({
          allocationId: body.allocationId,
          confirmedBy: user.id,
          status: body.status,
          vehicleId,
          vehiclePlate: body.vehiclePlate || null,
          pickupDate: body.pickupDate || null,
          pickupTime: body.pickupTime || null,
          etaMdc: body.etaMdc ? new Date(body.etaMdc) : null,
          exception: body.exception ?? false,
          closingDate: body.closingDate || null,
          etdVessel: body.etdVessel || null,
        })
        .returning();

      // Update allocation status
      await db
        .update(allocations)
        .set({
          status: body.status,
          updatedAt: new Date(),
        })
        .where(eq(allocations.id, body.allocationId));

      // Auto-create trip if confirmed with vehicle
      let trip = null;
      if (body.status === 'confirmed' && body.vehiclePlate) {
        try {
          trip = await createOrGroupTrip({
            transporterOrgId: allocation.transporterOrgId,
            vehiclePlate: body.vehiclePlate,
            deliveryOrderId: allocation.deliveryOrderId,
          });
        } catch (err: any) {
          // Trip creation failure shouldn't block confirmation
          logger.error('Trip creation failed', { error: err.message });
        }
      }

      set.status = 201;
      return { confirmation, trip };
    },
    {
      role: [UserRole.TRANSPORTER_MANAGER],
      body: t.Object({
        allocationId: t.String(),
        status: t.Union([t.Literal('confirmed'), t.Literal('not_confirmed')]),
        vehiclePlate: t.Optional(t.String()),
        pickupDate: t.Optional(t.String()),
        pickupTime: t.Optional(t.String()),
        etaMdc: t.Optional(t.String()),
        exception: t.Optional(t.Boolean()),
        closingDate: t.Optional(t.String()),
        etdVessel: t.Optional(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, user, set }) => {
      const existing = await db
        .select({
          id: confirmations.id,
          allocationId: confirmations.allocationId,
          transporterOrgId: allocations.transporterOrgId,
        })
        .from(confirmations)
        .leftJoin(allocations, eq(confirmations.allocationId, allocations.id))
        .where(eq(confirmations.id, params.id))
        .limit(1);

      if (existing.length === 0) {
        set.status = 404;
        return { error: 'Confirmation not found' };
      }

      if (user.organizationId !== existing[0].transporterOrgId) {
        set.status = 403;
        return { error: 'You can only update confirmations for your organization' };
      }

      // Resolve vehicleId if plate changed
      let vehicleId: string | undefined;
      if (body.vehiclePlate) {
        const vehicle = await db.query.vehicles.findFirst({
          where: eq(vehicles.plateNumber, body.vehiclePlate),
        });
        if (vehicle) {
          vehicleId = vehicle.id;
        }
      }

      const updateData: any = {
        updatedAt: new Date(),
      };
      if (body.vehiclePlate !== undefined) updateData.vehiclePlate = body.vehiclePlate;
      if (vehicleId !== undefined) updateData.vehicleId = vehicleId;
      if (body.pickupDate !== undefined) updateData.pickupDate = body.pickupDate;
      if (body.pickupTime !== undefined) updateData.pickupTime = body.pickupTime;
      if (body.etaMdc !== undefined) updateData.etaMdc = body.etaMdc ? new Date(body.etaMdc) : null;
      if (body.exception !== undefined) updateData.exception = body.exception;
      if (body.closingDate !== undefined) updateData.closingDate = body.closingDate;
      if (body.etdVessel !== undefined) updateData.etdVessel = body.etdVessel;

      const [updated] = await db
        .update(confirmations)
        .set(updateData)
        .where(eq(confirmations.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [UserRole.TRANSPORTER_MANAGER],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        vehiclePlate: t.Optional(t.String()),
        pickupDate: t.Optional(t.String()),
        pickupTime: t.Optional(t.String()),
        etaMdc: t.Optional(t.String()),
        exception: t.Optional(t.Boolean()),
        closingDate: t.Optional(t.String()),
        etdVessel: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/stats',
    async ({ user }) => {
      const conditions: any[] = [];

      if (user.role === UserRole.TRANSPORTER_MANAGER && user.organizationId) {
        conditions.push(eq(allocations.transporterOrgId, user.organizationId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const stats = await db
        .select({
          status: allocations.status,
          count: count(),
        })
        .from(allocations)
        .where(whereClause)
        .groupBy(allocations.status);

      const result: Record<string, number> = {
        pending: 0,
        confirmed: 0,
        not_confirmed: 0,
        expired: 0,
      };

      for (const row of stats) {
        result[row.status] = row.count;
      }

      return result;
    },
    {
      auth: true,
    }
  );
