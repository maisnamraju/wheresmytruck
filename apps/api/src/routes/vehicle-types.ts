import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { vehicleTypes } from '@wmt/db';
import { UserRole } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const vehicleTypeRoutes = new Elysia({ prefix: '/vehicle-types' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const search = query.search as string | undefined;
      const sortField = (query.sort as string) || 'name';
      const sortOrder = (query.order as 'asc' | 'desc') || 'asc';

      const searchCondition = search
        ? buildSearchCondition([vehicleTypes.code, vehicleTypes.name], search)
        : undefined;

      const activeCondition = eq(vehicleTypes.isActive, true);
      const conditions = and(searchCondition, activeCondition);

      const sortColumn =
        sortField === 'code' ? vehicleTypes.code :
        sortField === 'capacityKg' ? vehicleTypes.capacityKg :
        sortField === 'createdAt' ? vehicleTypes.createdAt :
        vehicleTypes.name;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(vehicleTypes)
          .where(conditions || undefined)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(vehicleTypes)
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
      }),
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const vt = await db.query.vehicleTypes.findFirst({
        where: eq(vehicleTypes.id, params.id),
      });
      if (!vt) {
        set.status = 404;
        return { error: 'Vehicle type not found' };
      }
      return vt;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      const existing = await db.query.vehicleTypes.findFirst({
        where: eq(vehicleTypes.code, body.code),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Vehicle type with this code already exists' };
      }

      const [vt] = await db
        .insert(vehicleTypes)
        .values({
          code: body.code,
          name: body.name,
          capacityKg: Number(body.capacityKg),
          capacityCbm: body.capacityCbm,
          lengthM: body.lengthM,
          widthM: body.widthM,
          heightM: body.heightM,
          costPerTripIdr: Number(body.costPerTripIdr),
          axles: Number(body.axles),
          wheels: Number(body.wheels),
          suitableFor: body.suitableFor,
        })
        .returning();

      set.status = 201;
      return vt;
    },
    {
      role: [UserRole.ADMIN],
      body: t.Object({
        code: t.String({ minLength: 1 }),
        name: t.String({ minLength: 1 }),
        capacityKg: t.String(),
        capacityCbm: t.String(),
        lengthM: t.String(),
        widthM: t.String(),
        heightM: t.String(),
        costPerTripIdr: t.String(),
        axles: t.String(),
        wheels: t.String(),
        suitableFor: t.Array(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.vehicleTypes.findFirst({
        where: eq(vehicleTypes.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Vehicle type not found' };
      }

      const [updated] = await db
        .update(vehicleTypes)
        .set({
          ...body,
          updatedAt: new Date(),
        })
        .where(eq(vehicleTypes.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [UserRole.ADMIN],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        code: t.Optional(t.String({ minLength: 1 })),
        name: t.Optional(t.String({ minLength: 1 })),
        capacityKg: t.Optional(t.String()),
        capacityCbm: t.Optional(t.String()),
        lengthM: t.Optional(t.String()),
        widthM: t.Optional(t.String()),
        heightM: t.Optional(t.String()),
        costPerTripIdr: t.Optional(t.String()),
        axles: t.Optional(t.String()),
        wheels: t.Optional(t.String()),
        suitableFor: t.Optional(t.Array(t.String())),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
