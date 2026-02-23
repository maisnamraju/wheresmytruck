import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { users } from '@wmt/db';
import { UserRole, ORG_SCOPED_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

function omitPassword(user: typeof users.$inferSelect) {
  const { passwordHash, ...rest } = user;
  return rest;
}

export const userRoutes = new Elysia({ prefix: '/users' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user: currentUser }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const search = query.search as string | undefined;
      const sortField = (query.sort as string) || 'name';
      const sortOrder = (query.order as 'asc' | 'desc') || 'asc';

      const searchCondition = search
        ? buildSearchCondition([users.name, users.email], search)
        : undefined;

      // Vendor users can only see users from their own org
      const orgCondition =
        ORG_SCOPED_ROLES.includes(currentUser.role as UserRole)
          ? eq(users.organizationId, currentUser.organizationId!)
          : undefined;

      const conditions = and(searchCondition, orgCondition);

      const sortColumn =
        sortField === 'email' ? users.email :
        sortField === 'role' ? users.role :
        sortField === 'createdAt' ? users.createdAt :
        users.name;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(users)
          .where(conditions || undefined)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(users)
          .where(conditions || undefined),
      ]);

      return paginatedResponse(data.map(omitPassword), totalResult[0].count, page, limit);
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
      const user = await db.query.users.findFirst({
        where: eq(users.id, params.id),
      });
      if (!user) {
        set.status = 404;
        return { error: 'User not found' };
      }
      return omitPassword(user);
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      // Check for duplicate email
      const existing = await db.query.users.findFirst({
        where: eq(users.email, body.email),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Email already in use' };
      }

      const passwordHash = await Bun.password.hash(body.password);

      const [user] = await db
        .insert(users)
        .values({
          email: body.email,
          passwordHash,
          name: body.name,
          role: body.role,
          organizationId: body.organizationId,
          phone: body.phone,
        })
        .returning();

      set.status = 201;
      return omitPassword(user);
    },
    {
      role: [UserRole.ADMIN],
      body: t.Object({
        email: t.String({ format: 'email' }),
        password: t.String({ minLength: 6 }),
        name: t.String({ minLength: 1 }),
        role: t.Union([
          t.Literal('admin'),
          t.Literal('sender_manager'),
          t.Literal('sender_assistant'),
          t.Literal('transporter_manager'),
          t.Literal('transporter_driver'),
          t.Literal('receiver_manager'),
          t.Literal('receiver_assistant'),
        ]),
        organizationId: t.Optional(t.String()),
        phone: t.Optional(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.users.findFirst({
        where: eq(users.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'User not found' };
      }

      const updateData: Record<string, unknown> = {
        ...body,
        updatedAt: new Date(),
      };

      // Hash password if being updated
      if (body.password) {
        updateData.passwordHash = await Bun.password.hash(body.password);
        delete updateData.password;
      }

      const [updated] = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, params.id))
        .returning();

      return omitPassword(updated);
    },
    {
      role: [UserRole.ADMIN],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        email: t.Optional(t.String({ format: 'email' })),
        password: t.Optional(t.String({ minLength: 6 })),
        name: t.Optional(t.String({ minLength: 1 })),
        role: t.Optional(
          t.Union([
            t.Literal('admin'),
            t.Literal('sender_manager'),
            t.Literal('sender_assistant'),
            t.Literal('transporter_manager'),
            t.Literal('transporter_driver'),
            t.Literal('receiver_manager'),
            t.Literal('receiver_assistant'),
          ])
        ),
        organizationId: t.Optional(t.String()),
        phone: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  )
  .delete(
    '/:id',
    async ({ params, set }) => {
      const existing = await db.query.users.findFirst({
        where: eq(users.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'User not found' };
      }

      // Soft delete
      await db
        .update(users)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(users.id, params.id));

      return { message: 'User deactivated' };
    },
    {
      role: [UserRole.ADMIN],
      params: t.Object({ id: t.String() }),
    }
  );
