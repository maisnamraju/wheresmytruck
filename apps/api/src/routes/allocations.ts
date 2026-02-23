import { Elysia, t } from 'elysia';
import { eq, count, and, gte, lte, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import { allocations, deliveryOrders, organizations, plants, distributors } from '@wmt/db';
import { UserRole, SENDER_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { parseCsvText, processAllocationImport } from '../services/csv-parser';

export const allocationRoutes = new Elysia({ prefix: '/allocations' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions: any[] = [];

      // Date range filter
      if (query.dateFrom) {
        conditions.push(gte(allocations.allocationDate, query.dateFrom));
      }
      if (query.dateTo) {
        conditions.push(lte(allocations.allocationDate, query.dateTo));
      }

      // Status filter
      if (query.status) {
        conditions.push(eq(allocations.status, query.status));
      }

      // Org filter: transporter_manager can only see their own org's allocations
      if (user.role === UserRole.TRANSPORTER_MANAGER && user.organizationId) {
        conditions.push(eq(allocations.transporterOrgId, user.organizationId));
      } else if (query.transporterOrgId) {
        conditions.push(eq(allocations.transporterOrgId, query.transporterOrgId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select({
            id: allocations.id,
            deliveryOrderId: allocations.deliveryOrderId,
            transporterOrgId: allocations.transporterOrgId,
            allocationDate: allocations.allocationDate,
            allocationBatch: allocations.allocationBatch,
            status: allocations.status,
            createdAt: allocations.createdAt,
            doNumber: deliveryOrders.doNumber,
            category: deliveryOrders.category,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            pieceCount: deliveryOrders.pieceCount,
            plantName: plants.name,
            plantCode: plants.code,
            distributorName: distributors.name,
            distributorCode: distributors.distributorCode,
            transporterName: organizations.name,
            transporterCode: organizations.code,
          })
          .from(allocations)
          .leftJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(organizations, eq(allocations.transporterOrgId, organizations.id))
          .where(whereClause)
          .orderBy(getSortOrder(allocations.allocationDate, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(allocations)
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
        status: t.Optional(t.String()),
        transporterOrgId: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const result = await db
        .select({
          id: allocations.id,
          deliveryOrderId: allocations.deliveryOrderId,
          transporterOrgId: allocations.transporterOrgId,
          allocationDate: allocations.allocationDate,
          allocationBatch: allocations.allocationBatch,
          status: allocations.status,
          createdAt: allocations.createdAt,
          doNumber: deliveryOrders.doNumber,
          category: deliveryOrders.category,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          pieceCount: deliveryOrders.pieceCount,
          incoterms: deliveryOrders.incoterms,
          shipToParty: deliveryOrders.shipToParty,
          plantName: plants.name,
          plantCode: plants.code,
          distributorName: distributors.name,
          distributorCode: distributors.distributorCode,
          transporterName: organizations.name,
          transporterCode: organizations.code,
        })
        .from(allocations)
        .leftJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
        .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
        .leftJoin(organizations, eq(allocations.transporterOrgId, organizations.id))
        .where(eq(allocations.id, params.id))
        .limit(1);

      if (result.length === 0) {
        set.status = 404;
        return { error: 'Allocation not found' };
      }
      return result[0];
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/import',
    async ({ body, set }) => {
      const file = body.file;
      const batch = body.batch || 'morning';
      const allocationDate = body.date || new Date().toISOString().split('T')[0];

      const text = await file.text();
      const rows = parseCsvText(text);

      if (rows.length === 0) {
        set.status = 400;
        return { error: 'CSV file is empty or has no data rows' };
      }

      const result = await processAllocationImport(rows, batch, allocationDate);

      return {
        message: `Import complete: ${result.created} created, ${result.updated} updated`,
        ...result,
      };
    },
    {
      role: [...SENDER_ROLES],
      body: t.Object({
        file: t.File(),
        batch: t.Optional(t.String()),
        date: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/export/csv',
    async ({ query, user, set }) => {
      const conditions: any[] = [];

      if (query.dateFrom) {
        conditions.push(gte(allocations.allocationDate, query.dateFrom));
      }
      if (query.dateTo) {
        conditions.push(lte(allocations.allocationDate, query.dateTo));
      }
      if (query.status) {
        conditions.push(eq(allocations.status, query.status));
      }
      if (user.role === UserRole.TRANSPORTER_MANAGER && user.organizationId) {
        conditions.push(eq(allocations.transporterOrgId, user.organizationId));
      } else if (query.transporterOrgId) {
        conditions.push(eq(allocations.transporterOrgId, query.transporterOrgId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const data = await db
        .select({
          doNumber: deliveryOrders.doNumber,
          category: deliveryOrders.category,
          plantCode: plants.code,
          shipToParty: deliveryOrders.shipToParty,
          distributorCode: distributors.distributorCode,
          incoterms: deliveryOrders.incoterms,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          pieceCount: deliveryOrders.pieceCount,
          transporterCode: organizations.code,
          allocationDate: allocations.allocationDate,
          status: allocations.status,
        })
        .from(allocations)
        .leftJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
        .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
        .leftJoin(organizations, eq(allocations.transporterOrgId, organizations.id))
        .where(whereClause)
        .orderBy(getSortOrder(allocations.allocationDate, 'desc'));

      const headers = [
        'DO Number',
        'Category',
        'Plant',
        'Ship-to-party',
        'Distributor',
        'Incoterms',
        'Volume CBM',
        'Weight KG',
        'Pieces',
        'Transporter Code',
        'Allocation Date',
        'Status',
      ];

      const csvRows = data.map((row) =>
        [
          row.doNumber,
          row.category,
          row.plantCode,
          row.shipToParty,
          row.distributorCode,
          row.incoterms,
          row.volumeCbm,
          row.weightKg,
          row.pieceCount,
          row.transporterCode,
          row.allocationDate,
          row.status,
        ]
          .map((v) => `"${(v ?? '').toString().replace(/"/g, '""')}"`)
          .join(',')
      );

      const csv = [headers.join(','), ...csvRows].join('\n');

      set.headers['Content-Type'] = 'text/csv';
      set.headers['Content-Disposition'] = 'attachment; filename="allocations.csv"';

      return csv;
    },
    {
      auth: true,
      query: t.Object({
        dateFrom: t.Optional(t.String()),
        dateTo: t.Optional(t.String()),
        status: t.Optional(t.String()),
        transporterOrgId: t.Optional(t.String()),
      }),
    }
  );
