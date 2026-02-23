import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { distributors } from '@wmt/db';
import { SENDER_ADMIN_ROLES } from '@frisianflag/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const distributorRoutes = new Elysia({ prefix: '/distributors' })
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
        ? buildSearchCondition(
            [distributors.name, distributors.distributorCode, distributors.city],
            search
          )
        : undefined;

      const sortColumn =
        sortField === 'code' ? distributors.distributorCode :
        sortField === 'city' ? distributors.city :
        sortField === 'createdAt' ? distributors.createdAt :
        distributors.name;

      const conditions = searchCondition ? and(searchCondition) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(distributors)
          .where(conditions)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(distributors)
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
      const dist = await db.query.distributors.findFirst({
        where: eq(distributors.id, params.id),
      });
      if (!dist) {
        set.status = 404;
        return { error: 'Distributor not found' };
      }
      return dist;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      const existing = await db.query.distributors.findFirst({
        where: eq(distributors.distributorCode, body.distributorCode),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Distributor code already exists' };
      }

      const [dist] = await db
        .insert(distributors)
        .values(body)
        .returning();

      set.status = 201;
      return dist;
    },
    {
      role: [...SENDER_ADMIN_ROLES],
      body: t.Object({
        distributorCode: t.String({ minLength: 1 }),
        name: t.String({ minLength: 1 }),
        city: t.Optional(t.String()),
        province: t.Optional(t.String()),
        latitude: t.Optional(t.String()),
        longitude: t.Optional(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.distributors.findFirst({
        where: eq(distributors.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Distributor not found' };
      }

      const [updated] = await db
        .update(distributors)
        .set({
          ...body,
          updatedAt: new Date(),
        })
        .where(eq(distributors.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [...SENDER_ADMIN_ROLES],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        distributorCode: t.Optional(t.String({ minLength: 1 })),
        name: t.Optional(t.String({ minLength: 1 })),
        city: t.Optional(t.String()),
        province: t.Optional(t.String()),
        latitude: t.Optional(t.String()),
        longitude: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
