import { Elysia, t } from 'elysia';
import { eq, and, count, or, ne, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  broadcastOrders,
  consignmentPlans,
  plants,
  distributors,
  organizations,
  allocations,
  confirmations,
  vehicles,
  broadcastQueues,
} from '@wmt/db';
import { BroadcastOrderStatus, BroadcastQueueStatus, ConsignmentPlanStatus, UserRole, SENDER_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { createOrGroupTrip } from '../services/trip';
import { logger } from '../lib/logger';

export const broadcastOrderRoutes = new Elysia({ prefix: '/broadcast-orders' })
  .use(jwtPlugin)
  // GET / — list broadcast orders
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions: any[] = [];

      // Category filter
      if (query.category) {
        conditions.push(eq(broadcastOrders.category, query.category));
      }

      // Delivery date filter
      if (query.deliveryDate) {
        conditions.push(eq(broadcastOrders.deliveryDate, query.deliveryDate));
      }

      // Vendor planner: visibility is open orders + own org's claimed/confirmed
      // Status filter is applied within that visibility scope
      if (user.role === UserRole.TRANSPORTER_MANAGER) {
        const visibilityCondition = user.organizationId
          ? or(
              eq(broadcastOrders.status, BroadcastOrderStatus.OPEN),
              eq(broadcastOrders.claimedByOrgId, user.organizationId),
            )
          : eq(broadcastOrders.status, BroadcastOrderStatus.OPEN);

        if (query.status) {
          conditions.push(and(visibilityCondition, eq(broadcastOrders.status, query.status)));
        } else {
          conditions.push(visibilityCondition);
        }
      } else if (query.status) {
        // sender roles see all — just apply status filter
        conditions.push(eq(broadcastOrders.status, query.status));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select({
            id: broadcastOrders.id,
            broadcastCode: broadcastOrders.broadcastCode,
            consignmentPlanId: broadcastOrders.consignmentPlanId,
            vehicleTypeCode: broadcastOrders.vehicleTypeCode,
            vehicleTypeName: broadcastOrders.vehicleTypeName,
            category: broadcastOrders.category,
            weightKg: broadcastOrders.weightKg,
            volumeCbm: broadcastOrders.volumeCbm,
            deliveryDate: broadcastOrders.deliveryDate,
            status: broadcastOrders.status,
            round: broadcastOrders.round,
            expiresAt: broadcastOrders.expiresAt,
            claimedByOrgId: broadcastOrders.claimedByOrgId,
            claimedAt: broadcastOrders.claimedAt,
            detailsDeadline: broadcastOrders.detailsDeadline,
            plantName: plants.name,
            plantCode: plants.code,
            distributorName: distributors.name,
            distributorCode: distributors.distributorCode,
            claimedByOrgName: organizations.name,
          })
          .from(broadcastOrders)
          .leftJoin(plants, eq(broadcastOrders.plantId, plants.id))
          .leftJoin(distributors, eq(broadcastOrders.distributorId, distributors.id))
          .leftJoin(organizations, eq(broadcastOrders.claimedByOrgId, organizations.id))
          .where(whereClause)
          .orderBy(getSortOrder(broadcastOrders.createdAt, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(broadcastOrders)
          .where(whereClause),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        status: t.Optional(t.String()),
        category: t.Optional(t.String()),
        deliveryDate: t.Optional(t.String()),
      }),
    },
  )
  // GET /:id — get single broadcast order
  .get(
    '/:id',
    async ({ params, set }) => {
      const result = await db
        .select({
          id: broadcastOrders.id,
          broadcastCode: broadcastOrders.broadcastCode,
          consignmentPlanId: broadcastOrders.consignmentPlanId,
          deliveryOrderId: broadcastOrders.deliveryOrderId,
          vehicleTypeId: broadcastOrders.vehicleTypeId,
          vehicleTypeCode: broadcastOrders.vehicleTypeCode,
          vehicleTypeName: broadcastOrders.vehicleTypeName,
          category: broadcastOrders.category,
          weightKg: broadcastOrders.weightKg,
          volumeCbm: broadcastOrders.volumeCbm,
          deliveryDate: broadcastOrders.deliveryDate,
          status: broadcastOrders.status,
          round: broadcastOrders.round,
          expiresAt: broadcastOrders.expiresAt,
          claimedByOrgId: broadcastOrders.claimedByOrgId,
          claimedAt: broadcastOrders.claimedAt,
          detailsDeadline: broadcastOrders.detailsDeadline,
          createdAt: broadcastOrders.createdAt,
          plantName: plants.name,
          plantCode: plants.code,
          distributorName: distributors.name,
          distributorCode: distributors.distributorCode,
          claimedByOrgName: organizations.name,
        })
        .from(broadcastOrders)
        .leftJoin(plants, eq(broadcastOrders.plantId, plants.id))
        .leftJoin(distributors, eq(broadcastOrders.distributorId, distributors.id))
        .leftJoin(organizations, eq(broadcastOrders.claimedByOrgId, organizations.id))
        .where(eq(broadcastOrders.id, params.id))
        .limit(1);

      if (result.length === 0) {
        set.status = 404;
        return { error: 'Broadcast order not found' };
      }

      return result[0];
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    },
  )
  // POST /:id/claim — vendor claims an open broadcast order
  .post(
    '/:id/claim',
    async ({ params, user, set }) => {
      if (!user.organizationId) {
        set.status = 403;
        return { error: 'You must belong to an organization to claim broadcast orders' };
      }

      const detailsDeadline = new Date(Date.now() + 60 * 60 * 1000); // now + 1 hour

      // Atomic claim: only succeeds if status is still 'open'
      const updated = await db
        .update(broadcastOrders)
        .set({
          status: BroadcastOrderStatus.CLAIMED,
          claimedByOrgId: user.organizationId,
          claimedByUserId: user.id,
          claimedAt: new Date(),
          detailsDeadline,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(broadcastOrders.id, params.id),
            eq(broadcastOrders.status, BroadcastOrderStatus.OPEN),
          ),
        )
        .returning();

      if (updated.length === 0) {
        // Check if the order exists at all
        const existing = await db.query.broadcastOrders.findFirst({
          where: eq(broadcastOrders.id, params.id),
        });

        if (!existing) {
          set.status = 404;
          return { error: 'Broadcast order not found' };
        }

        set.status = 409;
        return { error: 'Broadcast order has already been claimed or is no longer open' };
      }

      return updated[0];
    },
    {
      role: [UserRole.TRANSPORTER_MANAGER],
      params: t.Object({ id: t.String() }),
    },
  )
  // POST /:id/confirm — vendor fills vehicle details and confirms
  .post(
    '/:id/confirm',
    async ({ params, body, user, set }) => {
      // Load the broadcast order
      const order = await db.query.broadcastOrders.findFirst({
        where: eq(broadcastOrders.id, params.id),
      });

      if (!order) {
        set.status = 404;
        return { error: 'Broadcast order not found' };
      }

      if (order.status !== BroadcastOrderStatus.CLAIMED) {
        set.status = 400;
        return { error: `Cannot confirm broadcast order with status '${order.status}'. Must be 'claimed'.` };
      }

      if (order.claimedByOrgId !== user.organizationId) {
        set.status = 403;
        return { error: 'You can only confirm broadcast orders claimed by your organization' };
      }

      // Check details deadline
      if (order.detailsDeadline && new Date() > order.detailsDeadline) {
        set.status = 400;
        return { error: 'Details deadline has passed. The order may be reassigned.' };
      }

      // Update broadcast order status to confirmed
      const [updatedOrder] = await db
        .update(broadcastOrders)
        .set({
          status: BroadcastOrderStatus.CONFIRMED,
          updatedAt: new Date(),
        })
        .where(eq(broadcastOrders.id, params.id))
        .returning();


      // If this broadcast order came from a queue, mark the queue entry as confirmed
      // and skip all remaining pending entries for the same slot
      if (updatedOrder.broadcastQueueId) {
        const confirmedQueue = await db.query.broadcastQueues.findFirst({
          where: eq(broadcastQueues.id, updatedOrder.broadcastQueueId),
        });

        await db
          .update(broadcastQueues)
          .set({ status: BroadcastQueueStatus.CONFIRMED })
          .where(eq(broadcastQueues.id, updatedOrder.broadcastQueueId));

        // Skip remaining pending entries for this slot
        if (confirmedQueue) {
          await db
            .update(broadcastQueues)
            .set({ status: BroadcastQueueStatus.SKIPPED })
            .where(
              and(
                eq(broadcastQueues.consignmentPlanId, confirmedQueue.consignmentPlanId),
                eq(broadcastQueues.slotIndex, confirmedQueue.slotIndex),
                eq(broadcastQueues.status, 'pending'),
              ),
            );
        }
      }
      // Create an allocation record
      const [allocation] = await db
        .insert(allocations)
        .values({
          deliveryOrderId: order.deliveryOrderId,
          transporterOrgId: order.claimedByOrgId!,
          allocationDate: order.deliveryDate,
          allocationBatch: 'broadcast',
          status: 'confirmed' as const,
        })
        .returning();

      // Resolve vehicleId from plate
      let vehicleId: string | null = null;
      const vehicle = await db.query.vehicles.findFirst({
        where: eq(vehicles.plateNumber, body.vehiclePlate),
      });
      if (vehicle) {
        vehicleId = vehicle.id;
      }

      // Create a confirmation record
      const [confirmation] = await db
        .insert(confirmations)
        .values({
          allocationId: allocation.id,
          confirmedBy: user.id,
          status: 'confirmed',
          vehicleId,
          vehiclePlate: body.vehiclePlate,
          pickupDate: body.pickupDate,
          pickupTime: body.pickupTime,
          etaMdc: body.etaMdc ? new Date(body.etaMdc) : null,
          closingDate: body.closingDate || null,
          etdVessel: body.etdVessel || null,
        })
        .returning();

      // Create or group trip
      let trip = null;
      try {
        trip = await createOrGroupTrip({
          transporterOrgId: order.claimedByOrgId!,
          vehiclePlate: body.vehiclePlate,
          deliveryOrderId: order.deliveryOrderId,
        });
      } catch (err: any) {
        logger.error('Trip creation failed', { error: err.message });
      }

      // Check if ALL broadcast orders for this consignment plan are now confirmed
      // For queued dispatches, check the queue status instead
      const hasQueues = await db
        .select({ count: count() })
        .from(broadcastQueues)
        .where(eq(broadcastQueues.consignmentPlanId, order.consignmentPlanId));

      let allFulfilled = false;

      if (hasQueues[0].count > 0) {
        // Queue-based dispatch: check if every slot has a confirmed entry
        const [pendingOrActive] = await db
          .select({ count: count() })
          .from(broadcastQueues)
          .where(
            and(
              eq(broadcastQueues.consignmentPlanId, order.consignmentPlanId),
              sql`${broadcastQueues.status} IN ('pending', 'active')`,
            ),
          );
        allFulfilled = pendingOrActive.count === 0;
      } else {
        // Legacy: all broadcast orders must be confirmed
        const [pendingCount] = await db
          .select({ count: count() })
          .from(broadcastOrders)
          .where(
            and(
              eq(broadcastOrders.consignmentPlanId, order.consignmentPlanId),
              ne(broadcastOrders.status, BroadcastOrderStatus.CONFIRMED),
            ),
          );
        allFulfilled = pendingCount.count === 0;
      }

      if (allFulfilled) {
        await db
          .update(consignmentPlans)
          .set({ status: ConsignmentPlanStatus.FULFILLED, updatedAt: new Date() })
          .where(eq(consignmentPlans.id, order.consignmentPlanId));
      }

      set.status = 201;
      return {
        broadcastOrder: updatedOrder,
        allocation,
        confirmation,
        trip,
      };
    },
    {
      role: [UserRole.TRANSPORTER_MANAGER],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        vehiclePlate: t.String(),
        pickupDate: t.String(),
        pickupTime: t.String(),
        etaMdc: t.Optional(t.String()),
        closingDate: t.Optional(t.String()),
        etdVessel: t.Optional(t.String()),
      }),
    },
  )
  // POST /:id/reassign — planner resets a claimed order back to open
  .post(
    '/:id/reassign',
    async ({ params, body, set }) => {
      const order = await db.query.broadcastOrders.findFirst({
        where: eq(broadcastOrders.id, params.id),
      });

      if (!order) {
        set.status = 404;
        return { error: 'Broadcast order not found' };
      }

      if (order.status !== BroadcastOrderStatus.CLAIMED) {
        set.status = 400;
        return { error: `Cannot reassign broadcast order with status '${order.status}'. Must be 'claimed'.` };
      }

      const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // now + 2 hours

      const [updated] = await db
        .update(broadcastOrders)
        .set({
          status: BroadcastOrderStatus.OPEN,
          claimedByOrgId: null,
          claimedByUserId: null,
          claimedAt: null,
          detailsDeadline: null,
          round: order.round + 1,
          expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(broadcastOrders.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [...SENDER_ROLES],
      params: t.Object({ id: t.String() }),
      body: t.Optional(
        t.Object({
          reason: t.Optional(t.String()),
        }),
      ),
    },
  );
