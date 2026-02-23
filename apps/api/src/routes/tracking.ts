import { Elysia, t } from 'elysia';
import { eq, and, between, count, sql, or, like, desc, asc } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  allocations,
  confirmations,
  deliveryStatuses,
  deliveryOrders,
  distributors,
  plants,
  trips,
  tripOrders,
  organizations,
} from '@wmt/db';
import { UserRole, ORG_SCOPED_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  paginatedResponse,
} from '../services/pagination';

export const trackingRoutes = new Elysia({ prefix: '/tracking' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 50, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions: any[] = [];

      // Date filter on allocation date
      if (query.dateFrom && query.dateTo) {
        conditions.push(
          between(allocations.allocationDate, query.dateFrom, query.dateTo),
        );
      }

      // Vendor planner: scope to own org
      if (ORG_SCOPED_ROLES.includes(user.role as UserRole) && user.organizationId) {
        conditions.push(eq(allocations.transporterOrgId, user.organizationId));
      } else if (query.orgId) {
        conditions.push(eq(allocations.transporterOrgId, query.orgId));
      }

      // Status filter on delivery status
      if (query.status) {
        conditions.push(eq(deliveryStatuses.currentStatus, query.status));
      }

      // Search across DO number, vehicle plate, driver phone
      if (query.search) {
        const term = `%${query.search.toLowerCase()}%`;
        conditions.push(
          or(
            like(sql`lower(${deliveryOrders.doNumber})`, term),
            like(sql`lower(${confirmations.vehiclePlate})`, term),
            like(sql`lower(${deliveryStatuses.driverPhone})`, term),
            like(sql`lower(${trips.tripCode})`, term),
          ),
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const sortOrder =
        query.order === 'asc'
          ? asc(allocations.allocationDate)
          : desc(allocations.allocationDate);

      const [data, totalResult] = await Promise.all([
        db
          .select({
            // Allocation
            allocationId: allocations.id,
            allocationDate: allocations.allocationDate,
            allocationStatus: allocations.status,
            // Delivery Order
            doId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            category: deliveryOrders.category,
            shipToParty: deliveryOrders.shipToParty,
            incoterms: deliveryOrders.incoterms,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            // Plant
            plantName: plants.name,
            plantCode: plants.code,
            // Distributor
            distributorName: distributors.name,
            distributorCity: distributors.city,
            // Confirmation
            vehiclePlate: confirmations.vehiclePlate,
            pickupDate: confirmations.pickupDate,
            pickupTime: confirmations.pickupTime,
            closingDate: confirmations.closingDate,
            etdVessel: confirmations.etdVessel,
            // Delivery status
            currentStatus: deliveryStatuses.currentStatus,
            entranceMdcAt: deliveryStatuses.entranceMdcAt,
            stuffingStartAt: deliveryStatuses.stuffingStartAt,
            stuffingFinishAt: deliveryStatuses.stuffingFinishAt,
            exitMdcAt: deliveryStatuses.exitMdcAt,
            arrivalAt: deliveryStatuses.arrivalAt,
            completedAt: deliveryStatuses.completedAt,
            // Trip
            tripCode: trips.tripCode,
            // Transporter
            transporterName: organizations.name,
          })
          .from(allocations)
          .leftJoin(
            deliveryOrders,
            eq(allocations.deliveryOrderId, deliveryOrders.id),
          )
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .leftJoin(
            distributors,
            eq(deliveryOrders.distributorId, distributors.id),
          )
          .leftJoin(
            confirmations,
            eq(confirmations.allocationId, allocations.id),
          )
          .leftJoin(
            tripOrders,
            eq(tripOrders.deliveryOrderId, deliveryOrders.id),
          )
          .leftJoin(trips, eq(tripOrders.tripId, trips.id))
          .leftJoin(
            deliveryStatuses,
            and(
              eq(deliveryStatuses.tripId, trips.id),
              eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id),
            ),
          )
          .leftJoin(
            organizations,
            eq(allocations.transporterOrgId, organizations.id),
          )
          .where(whereClause)
          .orderBy(sortOrder)
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(allocations)
          .leftJoin(
            deliveryOrders,
            eq(allocations.deliveryOrderId, deliveryOrders.id),
          )
          .leftJoin(
            confirmations,
            eq(confirmations.allocationId, allocations.id),
          )
          .leftJoin(
            tripOrders,
            eq(tripOrders.deliveryOrderId, deliveryOrders.id),
          )
          .leftJoin(trips, eq(tripOrders.tripId, trips.id))
          .leftJoin(
            deliveryStatuses,
            and(
              eq(deliveryStatuses.tripId, trips.id),
              eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id),
            ),
          )
          .where(whereClause),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        dateFrom: t.Optional(t.String()),
        dateTo: t.Optional(t.String()),
        orgId: t.Optional(t.String()),
        status: t.Optional(t.String()),
        search: t.Optional(t.String()),
        sort: t.Optional(t.String()),
        order: t.Optional(t.String()),
      }),
    },
  )
  .get(
    '/export/csv',
    async ({ query, user, set }) => {
      const conditions: any[] = [];

      if (query.dateFrom && query.dateTo) {
        conditions.push(
          between(allocations.allocationDate, query.dateFrom, query.dateTo),
        );
      }

      if (ORG_SCOPED_ROLES.includes(user.role as UserRole) && user.organizationId) {
        conditions.push(eq(allocations.transporterOrgId, user.organizationId));
      }

      const whereClause =
        conditions.length > 0 ? and(...conditions) : undefined;

      const rows = await db
        .select({
          doNumber: deliveryOrders.doNumber,
          category: deliveryOrders.category,
          shipToParty: deliveryOrders.shipToParty,
          incoterms: deliveryOrders.incoterms,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          plantName: plants.name,
          distributorName: distributors.name,
          distributorCity: distributors.city,
          allocationDate: allocations.allocationDate,
          allocationStatus: allocations.status,
          vehiclePlate: confirmations.vehiclePlate,
          pickupDate: confirmations.pickupDate,
          pickupTime: confirmations.pickupTime,
          currentStatus: deliveryStatuses.currentStatus,
          tripCode: trips.tripCode,
        })
        .from(allocations)
        .leftJoin(
          deliveryOrders,
          eq(allocations.deliveryOrderId, deliveryOrders.id),
        )
        .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
        .leftJoin(
          distributors,
          eq(deliveryOrders.distributorId, distributors.id),
        )
        .leftJoin(
          confirmations,
          eq(confirmations.allocationId, allocations.id),
        )
        .leftJoin(
          tripOrders,
          eq(tripOrders.deliveryOrderId, deliveryOrders.id),
        )
        .leftJoin(trips, eq(tripOrders.tripId, trips.id))
        .leftJoin(
          deliveryStatuses,
          and(
            eq(deliveryStatuses.tripId, trips.id),
            eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id),
          ),
        )
        .where(whereClause)
        .orderBy(desc(allocations.allocationDate));

      const headers = [
        'DO Number',
        'Category',
        'Ship-to Party',
        'Incoterms',
        'Volume (CBM)',
        'Weight (KG)',
        'Plant',
        'Distributor',
        'City',
        'Allocation Date',
        'Allocation Status',
        'Vehicle Plate',
        'Pickup Date',
        'Pickup Time',
        'Delivery Status',
        'Trip Code',
      ];

      const csvLines = [headers.join(',')];
      for (const row of rows) {
        csvLines.push(
          [
            row.doNumber || '',
            row.category || '',
            `"${(row.shipToParty || '').replace(/"/g, '""')}"`,
            row.incoterms || '',
            row.volumeCbm || '',
            row.weightKg || '',
            `"${(row.plantName || '').replace(/"/g, '""')}"`,
            `"${(row.distributorName || '').replace(/"/g, '""')}"`,
            row.distributorCity || '',
            row.allocationDate || '',
            row.allocationStatus || '',
            row.vehiclePlate || '',
            row.pickupDate || '',
            row.pickupTime || '',
            row.currentStatus || '',
            row.tripCode || '',
          ].join(','),
        );
      }

      set.headers['content-type'] = 'text/csv';
      set.headers['content-disposition'] =
        'attachment; filename="tracking-export.csv"';
      return csvLines.join('\n');
    },
    {
      auth: true,
      query: t.Object({
        dateFrom: t.Optional(t.String()),
        dateTo: t.Optional(t.String()),
      }),
    },
  );
