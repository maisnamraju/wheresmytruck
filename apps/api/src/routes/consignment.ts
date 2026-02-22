import { Elysia, t } from 'elysia';
import { eq, count, and, inArray, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import { products, vehicleTypes, consignmentPlans, consignmentPlanItems, deliveryOrders } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { optimizeVehicles } from '../services/consignment-optimizer';

export const consignmentRoutes = new Elysia({ prefix: '/consignment' })
  .use(jwtPlugin)
  .post(
    '/calculate',
    async ({ body, set }) => {
      const productIds = body.items.map((item: { productId: string }) => item.productId);
      const productRows = await db
        .select()
        .from(products)
        .where(and(
          inArray(products.id, productIds),
          eq(products.isActive, true),
        ));

      if (productRows.length !== productIds.length) {
        set.status = 400;
        return { error: 'One or more products not found or inactive' };
      }

      const productMap = new Map(productRows.map((p) => [p.id, p]));

      const optimizerItems = body.items.map((item: { productId: string; caseQuantity: number }) => {
        const p = productMap.get(item.productId)!;
        return {
          productId: item.productId,
          caseQuantity: item.caseQuantity,
          caseWeightKg: Number(p.caseWeightKg),
          caseVolumeCbm: Number(p.caseVolumeCbm),
        };
      });

      const allVehicleTypes = await db
        .select()
        .from(vehicleTypes)
        .where(eq(vehicleTypes.isActive, true));

      const suitableVehicles = allVehicleTypes
        .filter((vt) => vt.suitableFor?.includes(body.category))
        .map((vt) => ({
          id: vt.id,
          code: vt.code,
          name: vt.name,
          capacityKg: vt.capacityKg,
          capacityCbm: Number(vt.capacityCbm),
          costPerTripIdr: vt.costPerTripIdr,
        }));

      let totalWeightKg = 0;
      let totalVolumeCbm = 0;
      for (const item of optimizerItems) {
        totalWeightKg += item.caseQuantity * item.caseWeightKg;
        totalVolumeCbm += item.caseQuantity * item.caseVolumeCbm;
      }

      const recommendations = optimizeVehicles(optimizerItems, suitableVehicles, body.category);

      return {
        totalWeightKg: Math.round(totalWeightKg * 100) / 100,
        totalVolumeCbm: Math.round(totalVolumeCbm * 1000000) / 1000000,
        totalCases: body.items.reduce((sum: number, item: { caseQuantity: number }) => sum + item.caseQuantity, 0),
        recommendations,
      };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      body: t.Object({
        items: t.Array(t.Object({
          productId: t.String(),
          caseQuantity: t.Number(),
        })),
        plantId: t.String(),
        distributorId: t.String(),
        category: t.String(),
      }),
    }
  )
  .post(
    '/plans',
    async ({ body, set, user }) => {
      const productIds = body.items.map((item: { productId: string }) => item.productId);
      const productRows = await db
        .select()
        .from(products)
        .where(inArray(products.id, productIds));

      const productMap = new Map(productRows.map((p) => [p.id, p]));

      let totalWeightKg = 0;
      let totalVolumeCbm = 0;
      const planItems = body.items.map((item: { productId: string; caseQuantity: number }) => {
        const p = productMap.get(item.productId)!;
        const weight = item.caseQuantity * Number(p.caseWeightKg);
        const volume = item.caseQuantity * Number(p.caseVolumeCbm);
        totalWeightKg += weight;
        totalVolumeCbm += volume;
        return {
          productId: item.productId,
          caseQuantity: item.caseQuantity,
          totalWeightKg: weight.toFixed(4),
          totalVolumeCbm: volume.toFixed(6),
        };
      });

      const allVehicleTypes = await db
        .select()
        .from(vehicleTypes)
        .where(eq(vehicleTypes.isActive, true));

      const suitableVehicles = allVehicleTypes
        .filter((vt) => vt.suitableFor?.includes(body.category))
        .map((vt) => ({
          id: vt.id,
          code: vt.code,
          name: vt.name,
          capacityKg: vt.capacityKg,
          capacityCbm: Number(vt.capacityCbm),
          costPerTripIdr: vt.costPerTripIdr,
        }));

      const optimizerItems = body.items.map((item: { productId: string; caseQuantity: number }) => {
        const p = productMap.get(item.productId)!;
        return {
          productId: item.productId,
          caseQuantity: item.caseQuantity,
          caseWeightKg: Number(p.caseWeightKg),
          caseVolumeCbm: Number(p.caseVolumeCbm),
        };
      });

      const recommendations = optimizeVehicles(optimizerItems, suitableVehicles, body.category);
      const selectedResult = recommendations[body.selectedRecommendationIndex] || recommendations[0];

      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const countResult = await db
        .select({ count: count() })
        .from(consignmentPlans)
        .where(sql`${consignmentPlans.planCode} like ${'CSG-' + today + '%'}`);
      const seq = String(countResult[0].count + 1).padStart(3, '0');
      const planCode = `CSG-${today}-${seq}`;

      const [plan] = await db
        .insert(consignmentPlans)
        .values({
          planCode,
          plantId: body.plantId,
          distributorId: body.distributorId,
          category: body.category,
          totalWeightKg: totalWeightKg.toFixed(4),
          totalVolumeCbm: totalVolumeCbm.toFixed(6),
          status: 'draft',
          optimizationResult: selectedResult,
          createdBy: user.id,
        })
        .returning();

      await db.insert(consignmentPlanItems).values(
        planItems.map((item) => ({
          consignmentPlanId: plan.id,
          ...item,
        })),
      );

      set.status = 201;
      return plan;
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      body: t.Object({
        plantId: t.String(),
        distributorId: t.String(),
        category: t.String(),
        items: t.Array(t.Object({
          productId: t.String(),
          caseQuantity: t.Number(),
        })),
        selectedRecommendationIndex: t.Number(),
      }),
    }
  )
  .get(
    '/plans',
    async ({ query }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const statusCondition = query.status
        ? eq(consignmentPlans.status, query.status)
        : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(consignmentPlans)
          .where(statusCondition || undefined)
          .orderBy(getSortOrder(consignmentPlans.createdAt, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(consignmentPlans)
          .where(statusCondition || undefined),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        status: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/plans/:id',
    async ({ params, set }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }

      const items = await db
        .select({
          id: consignmentPlanItems.id,
          productId: consignmentPlanItems.productId,
          caseQuantity: consignmentPlanItems.caseQuantity,
          totalWeightKg: consignmentPlanItems.totalWeightKg,
          totalVolumeCbm: consignmentPlanItems.totalVolumeCbm,
          productSku: products.sku,
          productName: products.name,
          productCategory: products.category,
          unitSize: products.unitSize,
        })
        .from(consignmentPlanItems)
        .innerJoin(products, eq(consignmentPlanItems.productId, products.id))
        .where(eq(consignmentPlanItems.consignmentPlanId, plan.id));

      return { ...plan, items };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/plans/:id/confirm',
    async ({ params, set }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }
      if (plan.status !== 'draft') {
        set.status = 400;
        return { error: 'Only draft plans can be confirmed' };
      }

      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const doCountResult = await db
        .select({ count: count() })
        .from(deliveryOrders)
        .where(sql`${deliveryOrders.doNumber} like ${'DO-CSG-' + today + '%'}`);
      const doSeq = String(doCountResult[0].count + 1).padStart(3, '0');
      const doNumber = `DO-CSG-${today}-${doSeq}`;

      const [createdDO] = await db
        .insert(deliveryOrders)
        .values({
          doNumber,
          category: plan.category,
          plantId: plan.plantId,
          distributorId: plan.distributorId,
          volumeCbm: plan.totalVolumeCbm,
          weightKg: plan.totalWeightKg,
        })
        .returning();

      await db
        .update(consignmentPlans)
        .set({ status: 'ordered', updatedAt: new Date() })
        .where(eq(consignmentPlans.id, params.id));

      return {
        deliveryOrder: createdDO,
        planCode: plan.planCode,
        status: 'ordered',
      };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      params: t.Object({ id: t.String() }),
    }
  );
