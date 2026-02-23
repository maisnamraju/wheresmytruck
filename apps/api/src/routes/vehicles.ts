import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { vehicles } from '@wmt/db';
import { UserRole, TRANSPORTER_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const vehicleRoutes = new Elysia({ prefix: '/vehicles' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const search = query.search as string | undefined;
      const sortField = (query.sort as string) || 'plateNumber';
      const sortOrder = (query.order as 'asc' | 'desc') || 'asc';

      const searchCondition = search
        ? buildSearchCondition([vehicles.plateNumber, vehicles.type], search)
        : undefined;

      // Vendor users only see their own vehicles
      const orgCondition =
        TRANSPORTER_ROLES.includes(user.role as UserRole)
          ? eq(vehicles.organizationId, user.organizationId!)
          : query.organizationId
            ? eq(vehicles.organizationId, query.organizationId)
            : undefined;

      const conditions = and(searchCondition, orgCondition);

      const sortColumn =
        sortField === 'type' ? vehicles.type :
        sortField === 'createdAt' ? vehicles.createdAt :
        vehicles.plateNumber;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(vehicles)
          .where(conditions || undefined)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(vehicles)
          .where(conditions || undefined),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        search: t.Optional(t.String()),
        sort: t.Optional(t.String()),
        order: t.Optional(t.String()),
        organizationId: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const vehicle = await db.query.vehicles.findFirst({
        where: eq(vehicles.id, params.id),
      });
      if (!vehicle) {
        set.status = 404;
        return { error: 'Vehicle not found' };
      }
      return vehicle;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set, user }) => {
      // Vendor planners can only add vehicles to their own org
      const orgId =
        user.role === UserRole.TRANSPORTER_MANAGER ? user.organizationId! : body.organizationId;

      if (!orgId) {
        set.status = 400;
        return { error: 'organizationId is required' };
      }

      // Check for duplicate plate
      const existing = await db.query.vehicles.findFirst({
        where: eq(vehicles.plateNumber, body.plateNumber),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Vehicle with this plate number already exists' };
      }

      const [vehicle] = await db
        .insert(vehicles)
        .values({
          organizationId: orgId,
          plateNumber: body.plateNumber,
          type: body.type,
          capacityCbm: body.capacityCbm,
          capacityKg: body.capacityKg,
        })
        .returning();

      set.status = 201;
      return vehicle;
    },
    {
      role: [UserRole.ADMIN, UserRole.TRANSPORTER_MANAGER],
      body: t.Object({
        organizationId: t.Optional(t.String()),
        plateNumber: t.String({ minLength: 3 }),
        type: t.Optional(t.String()),
        capacityCbm: t.Optional(t.String()),
        capacityKg: t.Optional(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.vehicles.findFirst({
        where: eq(vehicles.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Vehicle not found' };
      }

      const [updated] = await db
        .update(vehicles)
        .set({
          ...body,
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [UserRole.ADMIN, UserRole.TRANSPORTER_MANAGER],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        plateNumber: t.Optional(t.String({ minLength: 3 })),
        type: t.Optional(t.String()),
        capacityCbm: t.Optional(t.String()),
        capacityKg: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
