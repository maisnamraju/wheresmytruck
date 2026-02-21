import { Elysia, t } from 'elysia';
import { eq } from 'drizzle-orm';
import { db } from '@wmt/db';
import { users } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';

export const authRoutes = new Elysia({ prefix: '/auth' })
  .use(jwtPlugin)
  .post(
    '/login',
    async ({ body, jwt, jwtRefresh, set, cookie: { refreshToken } }) => {
      const user = await db.query.users.findFirst({
        where: eq(users.email, body.email),
      });

      if (!user || !user.isActive) {
        set.status = 401;
        return { error: 'Invalid email or password' };
      }

      const validPassword = await Bun.password.verify(body.password, user.passwordHash);
      if (!validPassword) {
        set.status = 401;
        return { error: 'Invalid email or password' };
      }

      const payload = {
        sub: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      };

      const accessToken = await jwt.sign(payload);
      const refresh = await jwtRefresh.sign(payload);

      refreshToken.set({
        value: refresh,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60,
        path: '/api/auth',
      });

      return {
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          organizationId: user.organizationId,
        },
      };
    },
    {
      body: t.Object({
        email: t.String({ format: 'email' }),
        password: t.String({ minLength: 6 }),
      }),
    }
  )
  .post(
    '/refresh',
    async ({ jwt, jwtRefresh, cookie: { refreshToken }, set }) => {
      if (!refreshToken.value) {
        set.status = 401;
        return { error: 'No refresh token' };
      }

      const payload = await jwtRefresh.verify(refreshToken.value);
      if (!payload) {
        set.status = 401;
        return { error: 'Invalid refresh token' };
      }

      const user = await db.query.users.findFirst({
        where: eq(users.id, payload.sub as string),
      });

      if (!user || !user.isActive) {
        set.status = 401;
        return { error: 'User not found or inactive' };
      }

      const newPayload = {
        sub: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      };

      const accessToken = await jwt.sign(newPayload);
      const newRefresh = await jwtRefresh.sign(newPayload);

      refreshToken.set({
        value: newRefresh,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60,
        path: '/api/auth',
      });

      return { accessToken };
    }
  )
  .post('/logout', ({ cookie: { refreshToken } }) => {
    refreshToken.remove();
    return { message: 'Logged out' };
  })
  .get('/me', ({ user }) => {
    return user;
  }, { auth: true });
