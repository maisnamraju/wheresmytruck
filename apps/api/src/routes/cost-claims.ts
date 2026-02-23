import { Elysia, t } from 'elysia';
import { eq, count, and, sum, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  costClaims,
  trips,
  deliveryOrders,
} from '@wmt/db';
import { UserRole, SENDER_ADMIN_ROLES, ORG_SCOPED_ROLES } from '@frisianflag/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const costClaimRoutes = new Elysia({ prefix: '/cost-claims' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions: any[] = [];

      // Vendor scoping: vendor_planner, driver, krani see only their org's claims
      if (
        ORG_SCOPED_ROLES.includes(user.role as UserRole) &&
        user.organizationId
      ) {
        conditions.push(eq(costClaims.vendorOrgId, user.organizationId));
      }

      // Status filter
      if (query.status) {
        conditions.push(eq(costClaims.status, query.status));
      }

      // Claim type filter
      if (query.claimType) {
        conditions.push(eq(costClaims.claimType, query.claimType));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select({
            id: costClaims.id,
            tripId: costClaims.tripId,
            tripCode: trips.tripCode,
            deliveryOrderId: costClaims.deliveryOrderId,
            vendorOrgId: costClaims.vendorOrgId,
            claimType: costClaims.claimType,
            amount: costClaims.amount,
            currency: costClaims.currency,
            description: costClaims.description,
            documentKeys: costClaims.documentKeys,
            status: costClaims.status,
            reviewedBy: costClaims.reviewedBy,
            reviewedAt: costClaims.reviewedAt,
            reviewNotes: costClaims.reviewNotes,
            submittedBy: costClaims.submittedBy,
            createdAt: costClaims.createdAt,
            updatedAt: costClaims.updatedAt,
          })
          .from(costClaims)
          .leftJoin(trips, eq(costClaims.tripId, trips.id))
          .where(whereClause)
          .orderBy(getSortOrder(costClaims.createdAt, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(costClaims)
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
        claimType: t.Optional(t.String()),
      }),
    }
  )
  .post(
    '/',
    async ({ body, user, set }) => {
      // Validate trip exists and belongs to user's org
      const trip = await db.query.trips.findFirst({
        where: eq(trips.id, body.tripId),
      });

      if (!trip) {
        set.status = 404;
        return { error: 'Trip not found' };
      }

      if (trip.transporterOrgId !== user.organizationId) {
        set.status = 403;
        return { error: 'You can only submit claims for trips assigned to your organization' };
      }

      const [claim] = await db
        .insert(costClaims)
        .values({
          tripId: body.tripId,
          deliveryOrderId: body.deliveryOrderId || null,
          vendorOrgId: user.organizationId!,
          claimType: body.claimType,
          amount: String(body.amount),
          description: body.description || null,
          documentKeys: body.documentKeys || [],
          submittedBy: user.id,
        })
        .returning();

      set.status = 201;
      return claim;
    },
    {
      role: [UserRole.TRANSPORTER_MANAGER],
      body: t.Object({
        tripId: t.String(),
        deliveryOrderId: t.Optional(t.String()),
        claimType: t.String(),
        amount: t.Union([t.String(), t.Number()]),
        description: t.Optional(t.String()),
        documentKeys: t.Optional(t.Array(t.String())),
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
        conditions.push(eq(costClaims.vendorOrgId, user.organizationId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      // Get counts by status
      const stats = await db
        .select({
          status: costClaims.status,
          count: count(),
        })
        .from(costClaims)
        .where(whereClause)
        .groupBy(costClaims.status);

      // Get total amount of approved claims
      const approvedConditions = [...conditions, eq(costClaims.status, 'approved')];
      const approvedWhereClause = approvedConditions.length > 0 ? and(...approvedConditions) : undefined;

      const [totalAmountResult] = await db
        .select({
          totalAmount: sql<string>`coalesce(sum(${costClaims.amount}), '0')`,
        })
        .from(costClaims)
        .where(approvedWhereClause);

      const result: Record<string, number> = {
        pending: 0,
        approved: 0,
        rejected: 0,
      };

      for (const row of stats) {
        result[row.status] = row.count;
      }

      return {
        ...result,
        totalAmount: totalAmountResult.totalAmount,
      };
    },
    {
      auth: true,
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const claim = await db.query.costClaims.findFirst({
        where: eq(costClaims.id, params.id),
      });

      if (!claim) {
        set.status = 404;
        return { error: 'Cost claim not found' };
      }

      return claim;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .patch(
    '/:id/approve',
    async ({ params, body, user, set }) => {
      const existing = await db.query.costClaims.findFirst({
        where: eq(costClaims.id, params.id),
      });

      if (!existing) {
        set.status = 404;
        return { error: 'Cost claim not found' };
      }

      if (existing.status !== 'pending') {
        set.status = 400;
        return { error: `Cost claim is already ${existing.status}` };
      }

      const [updated] = await db
        .update(costClaims)
        .set({
          status: 'approved',
          reviewedBy: user.id,
          reviewedAt: new Date(),
          reviewNotes: body.reviewNotes || null,
          updatedAt: new Date(),
        })
        .where(eq(costClaims.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [...SENDER_ADMIN_ROLES],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        reviewNotes: t.Optional(t.String()),
      }),
    }
  )
  .patch(
    '/:id/reject',
    async ({ params, body, user, set }) => {
      const existing = await db.query.costClaims.findFirst({
        where: eq(costClaims.id, params.id),
      });

      if (!existing) {
        set.status = 404;
        return { error: 'Cost claim not found' };
      }

      if (existing.status !== 'pending') {
        set.status = 400;
        return { error: `Cost claim is already ${existing.status}` };
      }

      const [updated] = await db
        .update(costClaims)
        .set({
          status: 'rejected',
          reviewedBy: user.id,
          reviewedAt: new Date(),
          reviewNotes: body.reviewNotes || null,
          updatedAt: new Date(),
        })
        .where(eq(costClaims.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [...SENDER_ADMIN_ROLES],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        reviewNotes: t.Optional(t.String()),
      }),
    }
  );
