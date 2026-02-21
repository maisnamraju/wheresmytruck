import { Elysia } from 'elysia';
import { jwt } from '@elysiajs/jwt';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  organizationId: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  organizationId: string | null;
}

export const jwtPlugin = new Elysia({ name: 'jwt-plugin' })
  .use(
    jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
      exp: process.env.JWT_EXPIRES_IN || '15m',
    })
  )
  .use(
    jwt({
      name: 'jwtRefresh',
      secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
      exp: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    })
  )
  .macro({
    auth(_value: boolean) {
      return {
        async resolve({ headers, jwt, set }) {
          const authHeader = headers.authorization;
          if (!authHeader?.startsWith('Bearer ')) {
            set.status = 401;
            return { user: null as any as AuthUser, __authError: { error: 'Unauthorized' } };
          }
          try {
            const payload = await jwt.verify(authHeader.slice(7)) as JwtPayload | false;
            if (!payload) {
              set.status = 401;
              return { user: null as any as AuthUser, __authError: { error: 'Invalid token' } };
            }
            return {
              user: {
                id: payload.sub,
                email: payload.email,
                role: payload.role,
                organizationId: payload.organizationId,
              } as AuthUser,
              __authError: null,
            };
          } catch {
            set.status = 401;
            return { user: null as any as AuthUser, __authError: { error: 'Invalid token' } };
          }
        },
        beforeHandle({ set, __authError }) {
          if (__authError) {
            set.status = 401;
            return __authError;
          }
        },
      };
    },
    role(roles: string[]) {
      return {
        async resolve({ headers, jwt, set }) {
          const authHeader = headers.authorization;
          if (!authHeader?.startsWith('Bearer ')) {
            set.status = 401;
            return { user: null as any as AuthUser, __authError: { error: 'Unauthorized' }, __roleError: null };
          }
          try {
            const payload = await jwt.verify(authHeader.slice(7)) as JwtPayload | false;
            if (!payload) {
              set.status = 401;
              return { user: null as any as AuthUser, __authError: { error: 'Invalid token' }, __roleError: null };
            }
            if (!roles.includes(payload.role)) {
              set.status = 403;
              return {
                user: {
                  id: payload.sub,
                  email: payload.email,
                  role: payload.role,
                  organizationId: payload.organizationId,
                } as AuthUser,
                __authError: null,
                __roleError: { error: `Forbidden. Required roles: ${roles.join(', ')}` },
              };
            }
            return {
              user: {
                id: payload.sub,
                email: payload.email,
                role: payload.role,
                organizationId: payload.organizationId,
              } as AuthUser,
              __authError: null,
              __roleError: null,
            };
          } catch {
            set.status = 401;
            return { user: null as any as AuthUser, __authError: { error: 'Invalid token' }, __roleError: null };
          }
        },
        beforeHandle({ set, __authError, __roleError }) {
          if (__authError) {
            set.status = 401;
            return __authError;
          }
          if (__roleError) {
            set.status = 403;
            return __roleError;
          }
        },
      };
    },
  });
