import { eq, and, between, count, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  allocations,
  deliveryStatuses,
  deliveryOrders,
  trips,
  vehicles,
} from '@wmt/db';

interface DashboardFilters {
  dateFrom?: string;
  dateTo?: string;
  orgId?: string;
}

export async function getDashboardStats(filters: DashboardFilters) {
  const conditions: any[] = [];

  if (filters.dateFrom && filters.dateTo) {
    conditions.push(
      between(allocations.allocationDate, filters.dateFrom, filters.dateTo),
    );
  }

  if (filters.orgId) {
    conditions.push(eq(allocations.transporterOrgId, filters.orgId));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  // Order status counts
  const orderStats = await db
    .select({
      total: count(),
      cancelled: count(
        sql`CASE WHEN ${allocations.status} = 'expired' THEN 1 END`,
      ),
      unconfirmed: count(
        sql`CASE WHEN ${allocations.status} = 'pending' THEN 1 END`,
      ),
      confirmed: count(
        sql`CASE WHEN ${allocations.status} = 'confirmed' THEN 1 END`,
      ),
      notConfirmed: count(
        sql`CASE WHEN ${allocations.status} = 'not_confirmed' THEN 1 END`,
      ),
    })
    .from(allocations)
    .where(whereClause);

  // Delivery status counts (for arrived vs not arrived)
  const deliveryStats = await db
    .select({
      notArrived: count(
        sql`CASE WHEN ${deliveryStatuses.currentStatus} IN ('planned', 'entrance_mdc', 'stuffing_start', 'stuffing_finish', 'exit_mdc') THEN 1 END`,
      ),
      arrived: count(
        sql`CASE WHEN ${deliveryStatuses.currentStatus} IN ('arrival_destination', 'unloading_start', 'unloading_finish', 'completed') THEN 1 END`,
      ),
      completed: count(
        sql`CASE WHEN ${deliveryStatuses.currentStatus} = 'completed' THEN 1 END`,
      ),
    })
    .from(deliveryStatuses);

  // Monthly aggregates (current month)
  const monthlyStats = await db
    .select({
      totalOrders: count(),
      cancelled: count(
        sql`CASE WHEN ${allocations.status} = 'expired' THEN 1 END`,
      ),
    })
    .from(allocations)
    .where(
      sql`date_trunc('month', ${allocations.createdAt}) = date_trunc('month', now())`,
    );

  // Truck utilization: active trips vs total vehicles
  const [activeTripsResult] = await db
    .select({ count: count() })
    .from(trips)
    .where(eq(trips.status, 'planned'));

  const [totalVehiclesResult] = await db
    .select({ count: count() })
    .from(vehicles);

  const stats = orderStats[0];
  const delivery = deliveryStats[0];
  const monthly = monthlyStats[0];
  const total = stats.total || 1;

  const performance = {
    confirmationRate: Math.round(((stats.confirmed || 0) / total) * 100),
    arrivalRate: Math.round(((delivery.arrived || 0) / Math.max(total, 1)) * 100),
    truckUtilization:
      totalVehiclesResult.count > 0
        ? Math.round(
            (activeTripsResult.count / totalVehiclesResult.count) * 100,
          )
        : 0,
    deliveryRate: Math.round(((delivery.completed || 0) / Math.max(total, 1)) * 100),
  };

  return {
    orderStatus: {
      total: stats.total,
      cancelled: stats.cancelled,
      unconfirmed: stats.unconfirmed,
      confirmed: stats.confirmed,
      notConfirmed: stats.notConfirmed,
      notArrived: delivery.notArrived,
      arrived: delivery.arrived,
    },
    monthly: {
      totalOrders: monthly.totalOrders,
      cancelled: monthly.cancelled,
    },
    performance,
  };
}
