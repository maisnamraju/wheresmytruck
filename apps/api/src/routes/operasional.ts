import { Elysia, t } from 'elysia';
import { eq, and, count, sql, inArray } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  trips,
  deliveryStatuses,
  deliveryOrders,
  distributors,
  vehicles,
  organizations,
} from '@wmt/db';
import { UserRole, ORG_SCOPED_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import { getPaginationOffset, paginatedResponse } from '../services/pagination';

const MDC_STATUSES = ['entrance_mdc', 'stuffing_start', 'stuffing_finish'];
const TRANSIT_STATUSES = ['exit_mdc'];
const DESTINATION_STATUSES = ['arrival_destination', 'unloading_start', 'unloading_finish'];
const ALL_ACTIVE = [...MDC_STATUSES, ...TRANSIT_STATUSES, ...DESTINATION_STATUSES];

export const operasionalRoutes = new Elysia({ prefix: '/operasional' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const date = query.date || new Date().toISOString().split('T')[0];

      const dateFilter = sql`${trips.createdAt}::date = ${date}`;

      const orgFilter =
        ORG_SCOPED_ROLES.includes(user.role as UserRole)
          ? eq(trips.transporterOrgId, user.organizationId!)
          : query.vendorId
            ? eq(trips.transporterOrgId, query.vendorId)
            : undefined;

      const baseConditions = orgFilter ? and(dateFilter, orgFilter) : dateFilter;

      // Stats
      const [activeResult] = await db
        .select({ count: count() })
        .from(trips)
        .where(baseConditions);

      const statCounts = await db
        .select({
          currentStatus: deliveryStatuses.currentStatus,
          count: count(),
        })
        .from(deliveryStatuses)
        .innerJoin(trips, eq(deliveryStatuses.tripId, trips.id))
        .where(baseConditions)
        .groupBy(deliveryStatuses.currentStatus);

      const statusMap = new Map(statCounts.map((r) => [r.currentStatus, r.count]));

      const stats = {
        activeTrips: activeResult.count,
        atMdc: MDC_STATUSES.reduce((s, k) => s + (statusMap.get(k) || 0), 0),
        inTransit: TRANSIT_STATUSES.reduce((s, k) => s + (statusMap.get(k) || 0), 0),
        atDestination: DESTINATION_STATUSES.reduce((s, k) => s + (statusMap.get(k) || 0), 0),
        completedToday: statusMap.get('completed') || 0,
      };

      const tripConditions: any[] = [dateFilter];
      if (orgFilter) tripConditions.push(orgFilter);

      if (query.status) {
        let statusGroup: string[];
        switch (query.status) {
          case 'at_mdc': statusGroup = MDC_STATUSES; break;
          case 'in_transit': statusGroup = TRANSIT_STATUSES; break;
          case 'at_destination': statusGroup = DESTINATION_STATUSES; break;
          case 'completed': statusGroup = ['completed']; break;
          default: statusGroup = [query.status]; break;
        }
        const matchingTripIds = db
          .selectDistinct({ tripId: deliveryStatuses.tripId })
          .from(deliveryStatuses)
          .where(inArray(deliveryStatuses.currentStatus, statusGroup));
        tripConditions.push(inArray(trips.id, matchingTripIds));
      }

      if (query.search) {
        const term = `%${query.search.trim().toLowerCase()}%`;
        const matchingTripsBySearch = db
          .selectDistinct({ tripId: deliveryStatuses.tripId })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .where(sql`lower(${deliveryOrders.doNumber}) like ${term}`);
        tripConditions.push(
          sql`(lower(${trips.tripCode}) like ${term} OR ${trips.id} IN (${matchingTripsBySearch}))`,
        );
      }

      const whereClause = and(...tripConditions);

      const [totalResult] = await db
        .select({ count: count() })
        .from(trips)
        .where(whereClause);

      const tripRows = await db
        .select({
          tripId: trips.id,
          tripCode: trips.tripCode,
          vendorName: organizations.name,
          vehiclePlate: vehicles.plateNumber,
          driverPhone: trips.driverPhone,
          createdAt: trips.createdAt,
        })
        .from(trips)
        .innerJoin(organizations, eq(trips.transporterOrgId, organizations.id))
        .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
        .where(whereClause)
        .orderBy(sql`${trips.updatedAt} desc nulls last`)
        .limit(limit)
        .offset(offset);

      const tripIds = tripRows.map((t) => t.tripId);
      const doRows =
        tripIds.length > 0
          ? await db
              .select({
                tripId: deliveryStatuses.tripId,
                deliveryOrderId: deliveryStatuses.deliveryOrderId,
                doNumber: deliveryOrders.doNumber,
                distributorName: distributors.name,
                currentStatus: deliveryStatuses.currentStatus,
                statusUpdatedAt: deliveryStatuses.updatedAt,
              })
              .from(deliveryStatuses)
              .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
              .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
              .where(inArray(deliveryStatuses.tripId, tripIds))
          : [];

      const dosByTrip = new Map<string, typeof doRows>();
      for (const row of doRows) {
        if (!dosByTrip.has(row.tripId)) dosByTrip.set(row.tripId, []);
        dosByTrip.get(row.tripId)!.push(row);
      }

      const STATUS_ORDER = [
        'planned', 'entrance_mdc', 'stuffing_start', 'stuffing_finish',
        'exit_mdc', 'arrival_destination', 'unloading_start', 'unloading_finish', 'completed',
      ];

      const data = tripRows.map((trip) => {
        const dos = dosByTrip.get(trip.tripId) || [];
        let worstIdx = STATUS_ORDER.length - 1;
        let latestUpdate: Date | null = null;
        for (const d of dos) {
          const idx = STATUS_ORDER.indexOf(d.currentStatus);
          if (idx >= 0 && idx < worstIdx) worstIdx = idx;
          if (d.statusUpdatedAt && (!latestUpdate || d.statusUpdatedAt > latestUpdate)) {
            latestUpdate = d.statusUpdatedAt;
          }
        }
        const overallStatus = STATUS_ORDER[worstIdx] || 'planned';
        const durationMs = latestUpdate ? Date.now() - new Date(latestUpdate).getTime() : 0;

        return {
          tripId: trip.tripId,
          tripCode: trip.tripCode,
          vendorName: trip.vendorName,
          vehiclePlate: trip.vehiclePlate,
          driverPhone: trip.driverPhone,
          deliveryOrders: dos.map((d) => ({
            deliveryOrderId: d.deliveryOrderId,
            doNumber: d.doNumber,
            distributorName: d.distributorName,
            currentStatus: d.currentStatus,
            statusUpdatedAt: d.statusUpdatedAt,
          })),
          overallStatus,
          statusDurationMinutes: Math.round(durationMs / 60000),
        };
      });

      return { stats, ...paginatedResponse(data, totalResult.count, page, limit) };
    },
    {
      auth: true,
      query: t.Object({
        date: t.Optional(t.String()),
        status: t.Optional(t.String()),
        vendorId: t.Optional(t.String()),
        search: t.Optional(t.String()),
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      }),
    },
  );
