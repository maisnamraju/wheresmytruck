import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { deliveryOrders, plants, distributors } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const deliveryOrderRoutes = new Elysia({ prefix: '/delivery-orders' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const search = query.search as string | undefined;
      const sortField = (query.sort as string) || 'doNumber';
      const sortOrder = (query.order as 'asc' | 'desc') || 'asc';

      const searchCondition = search
        ? buildSearchCondition([deliveryOrders.doNumber, deliveryOrders.shipToParty], search)
        : undefined;

      const sortColumn =
        sortField === 'category' ? deliveryOrders.category :
        sortField === 'createdAt' ? deliveryOrders.createdAt :
        deliveryOrders.doNumber;

      const conditions = searchCondition ? and(searchCondition) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select({
            id: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            category: deliveryOrders.category,
            plantId: deliveryOrders.plantId,
            distributorId: deliveryOrders.distributorId,
            incoterms: deliveryOrders.incoterms,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            pieceCount: deliveryOrders.pieceCount,
            shipToParty: deliveryOrders.shipToParty,
            createdAt: deliveryOrders.createdAt,
            updatedAt: deliveryOrders.updatedAt,
            plantName: plants.name,
            plantCode: plants.code,
            distributorName: distributors.name,
            distributorCode: distributors.distributorCode,
          })
          .from(deliveryOrders)
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .where(conditions)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(deliveryOrders)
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
      const doRecord = await db
        .select({
          id: deliveryOrders.id,
          doNumber: deliveryOrders.doNumber,
          category: deliveryOrders.category,
          plantId: deliveryOrders.plantId,
          distributorId: deliveryOrders.distributorId,
          incoterms: deliveryOrders.incoterms,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          pieceCount: deliveryOrders.pieceCount,
          shipToParty: deliveryOrders.shipToParty,
          createdAt: deliveryOrders.createdAt,
          updatedAt: deliveryOrders.updatedAt,
          plantName: plants.name,
          plantCode: plants.code,
          distributorName: distributors.name,
          distributorCode: distributors.distributorCode,
        })
        .from(deliveryOrders)
        .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
        .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
        .where(eq(deliveryOrders.id, params.id))
        .limit(1);

      if (doRecord.length === 0) {
        set.status = 404;
        return { error: 'Delivery order not found' };
      }
      return doRecord[0];
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  );
