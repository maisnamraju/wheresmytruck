import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { products } from '@wmt/db';
import { UserRole } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const productRoutes = new Elysia({ prefix: '/products' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const search = query.search as string | undefined;
      const sortField = (query.sort as string) || 'name';
      const sortOrder = (query.order as 'asc' | 'desc') || 'asc';

      const searchCondition = search
        ? buildSearchCondition([products.sku, products.name], search)
        : undefined;

      const categoryCondition = query.category
        ? eq(products.category, query.category)
        : undefined;

      const activeCondition = eq(products.isActive, true);
      const conditions = and(searchCondition, categoryCondition, activeCondition);

      const sortColumn =
        sortField === 'sku' ? products.sku :
        sortField === 'category' ? products.category :
        sortField === 'createdAt' ? products.createdAt :
        products.name;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(products)
          .where(conditions || undefined)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(products)
          .where(conditions || undefined),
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
        category: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const product = await db.query.products.findFirst({
        where: eq(products.id, params.id),
      });
      if (!product) {
        set.status = 404;
        return { error: 'Product not found' };
      }
      return product;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      const existing = await db.query.products.findFirst({
        where: eq(products.sku, body.sku),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Product with this SKU already exists' };
      }

      const caseVolumeCbm = (
        Number(body.caseLengthCm) *
        Number(body.caseWidthCm) *
        Number(body.caseHeightCm) /
        1000000
      ).toFixed(6);

      const [product] = await db
        .insert(products)
        .values({
          sku: body.sku,
          name: body.name,
          category: body.category,
          unitSize: body.unitSize,
          unitsPerCase: Number(body.unitsPerCase),
          caseLengthCm: body.caseLengthCm,
          caseWidthCm: body.caseWidthCm,
          caseHeightCm: body.caseHeightCm,
          caseWeightKg: body.caseWeightKg,
          caseVolumeCbm,
        })
        .returning();

      set.status = 201;
      return product;
    },
    {
      role: [UserRole.ADMIN],
      body: t.Object({
        sku: t.String({ minLength: 1 }),
        name: t.String({ minLength: 1 }),
        category: t.String(),
        unitSize: t.String({ minLength: 1 }),
        unitsPerCase: t.String(),
        caseLengthCm: t.String(),
        caseWidthCm: t.String(),
        caseHeightCm: t.String(),
        caseWeightKg: t.String(),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.products.findFirst({
        where: eq(products.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Product not found' };
      }

      const updateData: Record<string, unknown> = { ...body, updatedAt: new Date() };

      if (body.caseLengthCm || body.caseWidthCm || body.caseHeightCm) {
        const l = Number(body.caseLengthCm || existing.caseLengthCm);
        const w = Number(body.caseWidthCm || existing.caseWidthCm);
        const h = Number(body.caseHeightCm || existing.caseHeightCm);
        updateData.caseVolumeCbm = (l * w * h / 1000000).toFixed(6);
      }

      const [updated] = await db
        .update(products)
        .set(updateData)
        .where(eq(products.id, params.id))
        .returning();

      return updated;
    },
    {
      role: [UserRole.ADMIN],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        sku: t.Optional(t.String({ minLength: 1 })),
        name: t.Optional(t.String({ minLength: 1 })),
        category: t.Optional(t.String()),
        unitSize: t.Optional(t.String()),
        unitsPerCase: t.Optional(t.String()),
        caseLengthCm: t.Optional(t.String()),
        caseWidthCm: t.Optional(t.String()),
        caseHeightCm: t.Optional(t.String()),
        caseWeightKg: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
