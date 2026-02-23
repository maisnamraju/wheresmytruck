import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { organizations } from '@wmt/db';
import { UserRole } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const organizationRoutes = new Elysia({ prefix: '/organizations' })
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
        ? buildSearchCondition([organizations.name, organizations.code], search)
        : undefined;

      const sortColumn =
        sortField === 'code' ? organizations.code :
        sortField === 'type' ? organizations.type :
        sortField === 'createdAt' ? organizations.createdAt :
        organizations.name;

      const conditions = searchCondition ? and(searchCondition) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(organizations)
          .where(conditions)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(organizations)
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
      const org = await db.query.organizations.findFirst({
        where: eq(organizations.id, params.id),
      });
      if (!org) {
        set.status = 404;
        return { error: 'Organization not found' };
      }
      return org;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      const [org] = await db
        .insert(organizations)
        .values({
          name: body.name,
          type: body.type,
          code: body.code,
        })
        .returning();
      set.status = 201;
      return org;
    },
    {
      role: [UserRole.ADMIN],
      body: t.Object({
        name: t.String({ minLength: 1 }),
        type: t.Union([t.Literal('sender'), t.Literal('transporter'), t.Literal('receiver')]),
        code: t.Optional(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.organizations.findFirst({
        where: eq(organizations.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Organization not found' };
      }

      const [updated] = await db
        .update(organizations)
        .set({
          ...body,
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [UserRole.ADMIN],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1 })),
        type: t.Optional(t.Union([t.Literal('sender'), t.Literal('transporter'), t.Literal('receiver')])),
        code: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
