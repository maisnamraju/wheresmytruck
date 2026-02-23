import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { plants } from '@wmt/db';
import { SENDER_ADMIN_ROLES } from '@frisianflag/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const plantRoutes = new Elysia({ prefix: '/plants' })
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
        ? buildSearchCondition([plants.name, plants.code, plants.city], search)
        : undefined;

      const sortColumn =
        sortField === 'code' ? plants.code :
        sortField === 'city' ? plants.city :
        sortField === 'createdAt' ? plants.createdAt :
        plants.name;

      const conditions = searchCondition ? and(searchCondition) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(plants)
          .where(conditions)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(plants)
          .where(conditions),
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
      const plant = await db.query.plants.findFirst({
        where: eq(plants.id, params.id),
      });
      if (!plant) {
        set.status = 404;
        return { error: 'Plant not found' };
      }
      return plant;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      const existing = await db.query.plants.findFirst({
        where: eq(plants.code, body.code),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Plant code already exists' };
      }

      const [plant] = await db
        .insert(plants)
        .values(body)
        .returning();

      set.status = 201;
      return plant;
    },
    {
      role: [...SENDER_ADMIN_ROLES],
      body: t.Object({
        code: t.String({ minLength: 1 }),
        name: t.String({ minLength: 1 }),
        city: t.Optional(t.String()),
        latitude: t.Optional(t.String()),
        longitude: t.Optional(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.plants.findFirst({
        where: eq(plants.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Plant not found' };
      }

      const [updated] = await db
        .update(plants)
        .set({
          ...body,
          updatedAt: new Date(),
        })
        .where(eq(plants.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [...SENDER_ADMIN_ROLES],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        code: t.Optional(t.String({ minLength: 1 })),
        name: t.Optional(t.String({ minLength: 1 })),
        city: t.Optional(t.String()),
        latitude: t.Optional(t.String()),
        longitude: t.Optional(t.String()),
      }),
    }
  );
