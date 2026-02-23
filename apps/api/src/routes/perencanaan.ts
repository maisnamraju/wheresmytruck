import { Elysia, t } from 'elysia';
import { eq, and, count, between, sql, sum } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  allocations,
  deliveryOrders,
  organizations,
  vehicles,
  trips,
  distributors,
} from '@wmt/db';
import { SENDER_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';

export const perencanaanRoutes = new Elysia({ prefix: '/perencanaan' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const startDate = query.startDate;
      const endDate = query.endDate;

      const dateFilter = between(allocations.allocationDate, startDate, endDate);

      const [totalDOsResult] = await db
        .select({ count: count() })
        .from(allocations)
        .where(dateFilter);

      const [allocatedResult] = await db
        .select({ count: count() })
        .from(allocations)
        .where(and(dateFilter, sql`${allocations.status} != 'pending'`));

      const [unallocatedResult] = await db
        .select({ count: count() })
        .from(allocations)
        .where(and(dateFilter, eq(allocations.status, 'pending')));

      const [vehiclesTotalResult] = await db
        .select({ count: count() })
        .from(vehicles)
        .where(eq(vehicles.isActive, true));

      const vehiclesAssignedRows = await db
        .selectDistinct({ vehicleId: trips.vehicleId })
        .from(trips)
        .where(
          and(
            sql`${trips.createdAt}::date >= ${startDate}`,
            sql`${trips.createdAt}::date <= ${endDate}`,
            sql`${trips.vehicleId} is not null`,
          ),
        );

      const vendorRows = await db
        .select({
          orgId: organizations.id,
          orgName: organizations.name,
          allocationDate: allocations.allocationDate,
          allocationCount: count(),
          allocatedCbm: sum(deliveryOrders.volumeCbm),
        })
        .from(allocations)
        .innerJoin(organizations, eq(allocations.transporterOrgId, organizations.id))
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .where(dateFilter)
        .groupBy(organizations.id, organizations.name, allocations.allocationDate)
        .orderBy(organizations.name, allocations.allocationDate);

      const orgCapacities = await db
        .select({
          orgId: vehicles.organizationId,
          totalCapacityCbm: sum(vehicles.capacityCbm),
        })
        .from(vehicles)
        .where(eq(vehicles.isActive, true))
        .groupBy(vehicles.organizationId);

      const capacityMap = new Map(orgCapacities.map((r) => [r.orgId, Number(r.totalCapacityCbm) || 0]));

      const vendorMap = new Map<string, { orgId: string; orgName: string; days: { date: string; allocationCount: number; allocatedCbm: number }[] }>();
      for (const row of vendorRows) {
        if (!vendorMap.has(row.orgId)) {
          vendorMap.set(row.orgId, { orgId: row.orgId, orgName: row.orgName, days: [] });
        }
        vendorMap.get(row.orgId)!.days.push({
          date: row.allocationDate,
          allocationCount: row.allocationCount,
          allocatedCbm: Number(row.allocatedCbm) || 0,
        });
      }

      const vendors = Array.from(vendorMap.values()).map((v) => ({
        ...v,
        totalCapacityCbm: capacityMap.get(v.orgId) || 0,
      }));

      return {
        summary: {
          totalDOs: totalDOsResult.count,
          allocated: allocatedResult.count,
          unallocated: unallocatedResult.count,
          vehiclesAssigned: vehiclesAssignedRows.length,
          vehiclesTotal: vehiclesTotalResult.count,
        },
        vendors,
      };
    },
    {
      role: [...SENDER_ROLES],
      query: t.Object({
        startDate: t.String(),
        endDate: t.String(),
      }),
    },
  )
  .get(
    '/:orgId/details',
    async ({ params, query }) => {
      const date = query.date;

      const dos = await db
        .select({
          deliveryOrderId: deliveryOrders.id,
          doNumber: deliveryOrders.doNumber,
          distributorName: distributors.name,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          category: deliveryOrders.category,
          allocationStatus: allocations.status,
        })
        .from(allocations)
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
        .where(
          and(
            eq(allocations.transporterOrgId, params.orgId),
            eq(allocations.allocationDate, date),
          ),
        );

      const allVehicles = await db
        .select({
          id: vehicles.id,
          plateNumber: vehicles.plateNumber,
          type: vehicles.type,
          capacityCbm: vehicles.capacityCbm,
        })
        .from(vehicles)
        .where(and(eq(vehicles.organizationId, params.orgId), eq(vehicles.isActive, true)));

      const assignedVehicleRows = await db
        .selectDistinct({ vehicleId: trips.vehicleId })
        .from(trips)
        .where(
          and(
            eq(trips.transporterOrgId, params.orgId),
            sql`${trips.createdAt}::date = ${date}`,
            sql`${trips.vehicleId} is not null`,
          ),
        );

      const assignedIds = new Set(assignedVehicleRows.map((r) => r.vehicleId));

      const vehiclesWithStatus = allVehicles.map((v) => ({
        ...v,
        status: assignedIds.has(v.id) ? 'assigned' : 'available',
      }));

      const totalCbm = allVehicles.reduce((s, v) => s + (Number(v.capacityCbm) || 0), 0);
      const allocatedCbm = dos.reduce((s, d) => s + (Number(d.volumeCbm) || 0), 0);

      return {
        deliveryOrders: dos,
        vehicles: vehiclesWithStatus,
        summary: {
          totalCapacityCbm: totalCbm,
          allocatedCbm,
          remainingCbm: totalCbm - allocatedCbm,
        },
      };
    },
    {
      role: [...SENDER_ROLES],
      params: t.Object({ orgId: t.String() }),
      query: t.Object({ date: t.String() }),
    },
  );
