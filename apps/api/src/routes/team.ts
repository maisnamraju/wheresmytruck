import { Elysia, t } from 'elysia';
import { eq, and, count } from 'drizzle-orm';
import { db } from '@wmt/db';
import { users } from '@wmt/db';
import { UserRole } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

function omitPassword(user: typeof users.$inferSelect) {
  const { passwordHash, ...rest } = user;
  return rest;
}

export const teamRoutes = new Elysia({ prefix: '/team' })
  .use(jwtPlugin)
  // List receiver_assistant users in manager's org
  .get(
    '/assistants',
    async ({ query, user: currentUser }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions = and(
        eq(users.role, UserRole.RECEIVER_ASSISTANT),
        eq(users.organizationId, currentUser.organizationId!)
      );

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(users)
          .where(conditions)
          .orderBy(getSortOrder(users.name, 'asc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(users)
          .where(conditions),
      ]);

      return paginatedResponse(data.map(omitPassword), totalResult[0].count, page, limit);
    },
    {
      role: [UserRole.RECEIVER_MANAGER],
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      }),
    }
  )
  // Create a receiver_assistant user in manager's org
  .post(
    '/assistants',
    async ({ body, user: currentUser, set }) => {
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
          role: UserRole.RECEIVER_ASSISTANT,
          organizationId: currentUser.organizationId!,
          phone: body.phone,
        })
        .returning();

      set.status = 201;
      return omitPassword(user);
    },
    {
      role: [UserRole.RECEIVER_MANAGER],
      body: t.Object({
        email: t.String({ format: 'email' }),
        password: t.String({ minLength: 6 }),
        name: t.String({ minLength: 1 }),
        phone: t.Optional(t.String()),
      }),
    }
  )
  // Update a receiver_assistant user (name, phone, isActive)
  .patch(
    '/assistants/:id',
    async ({ params, body, user: currentUser, set }) => {
      const existing = await db.query.users.findFirst({
        where: eq(users.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'User not found' };
      }
      // Ensure target is a receiver_assistant in the same org
      if (
        existing.role !== UserRole.RECEIVER_ASSISTANT ||
        existing.organizationId !== currentUser.organizationId
      ) {
        set.status = 403;
        return { error: 'Not allowed to modify this user' };
      }

      const [updated] = await db
        .update(users)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(users.id, params.id))
        .returning();

      return omitPassword(updated);
    },
    {
      role: [UserRole.RECEIVER_MANAGER],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1 })),
        phone: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
