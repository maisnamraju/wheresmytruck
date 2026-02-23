import { Elysia, t } from 'elysia';
import { eq, count, and, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  podDocuments,
  deliveryOrders,
  distributors,
  trips,
} from '@wmt/db';
import { UserRole, SENDER_ROLES, ORG_SCOPED_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const podRoutes = new Elysia({ prefix: '/pod' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions: any[] = [];

      // Vendor scoping: vendor_planner, driver, krani see only their org's PODs
      if (
        ORG_SCOPED_ROLES.includes(user.role as UserRole) &&
        user.organizationId
      ) {
        conditions.push(eq(podDocuments.vendorOrgId, user.organizationId));
      }

      // Trip filter
      if (query.tripId) {
        conditions.push(eq(podDocuments.tripId, query.tripId));
      }

      // Status filter
      if (query.status) {
        conditions.push(eq(podDocuments.status, query.status));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select({
            id: podDocuments.id,
            deliveryOrderId: podDocuments.deliveryOrderId,
            doNumber: deliveryOrders.doNumber,
            tripId: podDocuments.tripId,
            vendorOrgId: podDocuments.vendorOrgId,
            distributorId: podDocuments.distributorId,
            distributorName: distributors.name,
            vehiclePlate: podDocuments.vehiclePlate,
            documentKey: podDocuments.documentKey,
            documentUrl: podDocuments.documentUrl,
            status: podDocuments.status,
            verifiedBy: podDocuments.verifiedBy,
            verifiedAt: podDocuments.verifiedAt,
            rejectionReason: podDocuments.rejectionReason,
            submittedBy: podDocuments.submittedBy,
            createdAt: podDocuments.createdAt,
            updatedAt: podDocuments.updatedAt,
          })
          .from(podDocuments)
          .leftJoin(deliveryOrders, eq(podDocuments.deliveryOrderId, deliveryOrders.id))
          .leftJoin(distributors, eq(podDocuments.distributorId, distributors.id))
          .where(whereClause)
          .orderBy(getSortOrder(podDocuments.createdAt, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(podDocuments)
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
        tripId: t.Optional(t.String()),
      }),
    }
  )
  .post(
    '/',
    async ({ body, user, set }) => {
      const [pod] = await db
        .insert(podDocuments)
        .values({
          deliveryOrderId: body.deliveryOrderId,
          tripId: body.tripId || null,
          vendorOrgId: user.organizationId!,
          distributorId: body.distributorId || null,
          distributorName: body.distributorName,
          vehiclePlate: body.vehiclePlate,
          documentKey: body.documentKey,
          submittedBy: user.id,
        })
        .returning();

      set.status = 201;
      return pod;
    },
    {
      role: [UserRole.TRANSPORTER_MANAGER, UserRole.TRANSPORTER_DRIVER],
      body: t.Object({
        deliveryOrderId: t.String(),
        doNumber: t.String(),
        distributorId: t.Optional(t.String()),
        distributorName: t.String(),
        vehiclePlate: t.String(),
        documentKey: t.String(),
        tripId: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/stats',
    async ({ user }) => {
      const conditions: any[] = [];

      if (
        ORG_SCOPED_ROLES.includes(user.role as UserRole) &&
        user.organizationId
      ) {
        conditions.push(eq(podDocuments.vendorOrgId, user.organizationId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const stats = await db
        .select({
          status: podDocuments.status,
          count: count(),
        })
        .from(podDocuments)
        .where(whereClause)
        .groupBy(podDocuments.status);

      const result: Record<string, number> = {
        submitted: 0,
        verified: 0,
        rejected: 0,
      };

      for (const row of stats) {
        result[row.status] = row.count;
      }

      return result;
    },
    {
      auth: true,
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const pod = await db.query.podDocuments.findFirst({
        where: eq(podDocuments.id, params.id),
      });

      if (!pod) {
        set.status = 404;
        return { error: 'POD not found' };
      }

      return pod;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .patch(
    '/:id/verify',
    async ({ params, user, set }) => {
      const existing = await db.query.podDocuments.findFirst({
        where: eq(podDocuments.id, params.id),
      });

      if (!existing) {
        set.status = 404;
        return { error: 'POD not found' };
      }

      if (existing.status !== 'submitted') {
        set.status = 400;
        return { error: `POD is already ${existing.status}` };
      }

      const [updated] = await db
        .update(podDocuments)
        .set({
          status: 'verified',
          verifiedBy: user.id,
          verifiedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(podDocuments.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [...SENDER_ROLES, UserRole.RECEIVER_MANAGER],
      params: t.Object({ id: t.String() }),
    }
  )
  .patch(
    '/:id/reject',
    async ({ params, body, user, set }) => {
      const existing = await db.query.podDocuments.findFirst({
        where: eq(podDocuments.id, params.id),
      });

      if (!existing) {
        set.status = 404;
        return { error: 'POD not found' };
      }

      if (existing.status !== 'submitted') {
        set.status = 400;
        return { error: `POD is already ${existing.status}` };
      }

      const [updated] = await db
        .update(podDocuments)
        .set({
          status: 'rejected',
          verifiedBy: user.id,
          verifiedAt: new Date(),
          rejectionReason: body.rejectionReason,
          updatedAt: new Date(),
        })
        .where(eq(podDocuments.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [...SENDER_ROLES, UserRole.RECEIVER_MANAGER],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        rejectionReason: t.String(),
      }),
    }
  );
