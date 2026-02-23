import { Elysia, t } from 'elysia';
import { eq, and, count, inArray, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  deliveryOrders,
  allocations,
  confirmations,
  deliveryStatuses,
  trips,
  vehicles,
  distributors,
  plants,
} from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import { getPaginationOffset, paginatedResponse } from '../services/pagination';

const MODE_CATEGORIES: Record<string, string[]> = {
  darat: ['GT_LAND', 'MT', 'STO'],
  laut: ['GT_SEA'],
  udara: [], // no categories yet
};

const ACTIVE_STATUSES = [
  'entrance_mdc',
  'stuffing_start',
  'stuffing_finish',
  'exit_mdc',
  'arrival_destination',
  'unloading_start',
  'unloading_finish',
];

export const pengirimanRoutes = new Elysia({ prefix: '/pengiriman' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const mode = query.mode || 'darat';
      const stage = query.stage || 'allocation';
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const categories = MODE_CATEGORIES[mode] || [];

      if (categories.length === 0) {
        return {
          stats: { pendingAllocations: 0, confirmed: 0, inTransit: 0, completedToday: 0 },
          ...paginatedResponse([], 0, page, limit),
        };
      }

      const categoryFilter = inArray(deliveryOrders.category, categories);

      // Stats
      const [pendingResult] = await db
        .select({ count: count() })
        .from(allocations)
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .where(and(categoryFilter, eq(allocations.status, 'pending')));

      const [confirmedResult] = await db
        .select({ count: count() })
        .from(allocations)
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .where(and(categoryFilter, eq(allocations.status, 'confirmed')));

      const [inTransitResult] = await db
        .select({ count: count() })
        .from(deliveryStatuses)
        .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
        .where(and(categoryFilter, inArray(deliveryStatuses.currentStatus, ACTIVE_STATUSES)));

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const [completedTodayResult] = await db
        .select({ count: count() })
        .from(deliveryStatuses)
        .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
        .where(
          and(
            categoryFilter,
            eq(deliveryStatuses.currentStatus, 'completed'),
            sql`${deliveryStatuses.completedAt} >= ${today.toISOString()}`,
          ),
        );

      const stats = {
        pendingAllocations: pendingResult.count,
        confirmed: confirmedResult.count,
        inTransit: inTransitResult.count,
        completedToday: completedTodayResult.count,
      };

      // Data by stage
      let data: any[] = [];
      let total = 0;

      if (stage === 'allocation') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .where(and(categoryFilter, eq(allocations.status, 'pending')));
        total = totalResult.count;

        data = await db
          .select({
            id: allocations.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: allocations.status,
            vehiclePlate: sql<string | null>`null`.as('vehiclePlate'),
            updatedAt: allocations.updatedAt,
          })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, eq(allocations.status, 'pending')))
          .limit(limit)
          .offset(offset);
      } else if (stage === 'confirmation') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .innerJoin(confirmations, eq(confirmations.allocationId, allocations.id))
          .where(and(categoryFilter, eq(allocations.status, 'confirmed')));
        total = totalResult.count;

        data = await db
          .select({
            id: allocations.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: allocations.status,
            vehiclePlate: confirmations.vehiclePlate,
            updatedAt: confirmations.updatedAt,
          })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .innerJoin(confirmations, eq(confirmations.allocationId, allocations.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, eq(allocations.status, 'confirmed')))
          .limit(limit)
          .offset(offset);
      } else if (stage === 'delivery') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .where(and(categoryFilter, inArray(deliveryStatuses.currentStatus, ACTIVE_STATUSES)));
        total = totalResult.count;

        data = await db
          .select({
            id: deliveryStatuses.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: deliveryStatuses.currentStatus,
            vehiclePlate: vehicles.plateNumber,
            updatedAt: deliveryStatuses.updatedAt,
          })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .innerJoin(trips, eq(deliveryStatuses.tripId, trips.id))
          .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, inArray(deliveryStatuses.currentStatus, ACTIVE_STATUSES)))
          .limit(limit)
          .offset(offset);
      } else if (stage === 'completed') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .where(and(categoryFilter, eq(deliveryStatuses.currentStatus, 'completed')));
        total = totalResult.count;

        data = await db
          .select({
            id: deliveryStatuses.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: deliveryStatuses.currentStatus,
            vehiclePlate: vehicles.plateNumber,
            updatedAt: deliveryStatuses.completedAt,
          })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .innerJoin(trips, eq(deliveryStatuses.tripId, trips.id))
          .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, eq(deliveryStatuses.currentStatus, 'completed')))
          .limit(limit)
          .offset(offset);
      }

      return { stats, ...paginatedResponse(data, total, page, limit) };
    },
    {
      auth: true,
      query: t.Object({
        mode: t.Optional(t.String()),
        stage: t.Optional(t.String()),
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      }),
    },
  );
