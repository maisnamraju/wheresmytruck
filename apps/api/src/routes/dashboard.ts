import { Elysia, t } from 'elysia';
import { UserRole, ORG_SCOPED_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import { getDashboardStats } from '../services/dashboard';

export const dashboardRoutes = new Elysia({ prefix: '/dashboard' })
  .use(jwtPlugin)
  .get(
    '/stats',
    async ({ query, user }) => {
      const filters: { dateFrom?: string; dateTo?: string; orgId?: string } = {};

      if (query.dateFrom) filters.dateFrom = query.dateFrom;
      if (query.dateTo) filters.dateTo = query.dateTo;

      // Org-scoped roles only see their own org stats
      if (ORG_SCOPED_ROLES.includes(user.role as UserRole) && user.organizationId) {
        filters.orgId = user.organizationId;
      } else if (query.orgId) {
        filters.orgId = query.orgId;
      }

      const stats = await getDashboardStats(filters);
      return stats;
    },
    {
      auth: true,
      query: t.Object({
        dateFrom: t.Optional(t.String()),
        dateTo: t.Optional(t.String()),
        orgId: t.Optional(t.String()),
      }),
    },
  );
