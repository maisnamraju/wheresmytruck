import { Elysia, t } from 'elysia';
import { eq, count, and, inArray, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import { products, vehicleTypes, consignmentPlans, consignmentPlanItems, deliveryOrders, broadcastOrders, organizations, trips, deliveryStatuses, broadcastQueues } from '@wmt/db';
import { BroadcastOrderStatus, BroadcastQueueStatus, ConsignmentPlanStatus, SENDER_ROLES } from '@wmt/shared';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { optimizeVehicles } from '../services/consignment-optimizer';

export const consignmentRoutes = new Elysia({ prefix: '/consignment' })
  .use(jwtPlugin)
  .get(
    '/vendors',
    async () => {
      const result = await db.execute(sql`
        SELECT
          o.id AS org_id,
          o.name AS org_name,
          ROUND(AVG(EXTRACT(EPOCH FROM (ds.completed_at - ds.entrance_mdc_at)) / 3600)::numeric, 1) AS avg_delivery_hours,
          COUNT(DISTINCT t.id)::int AS completed_trips
        FROM organizations o
        LEFT JOIN trips t ON t.transporter_org_id = o.id AND t.status = 'completed'
        LEFT JOIN delivery_statuses ds ON ds.trip_id = t.id
          AND ds.current_status = 'completed'
          AND ds.entrance_mdc_at IS NOT NULL
          AND ds.completed_at IS NOT NULL
        WHERE o.type = 'transporter'
        GROUP BY o.id, o.name
        ORDER BY avg_delivery_hours ASC NULLS LAST
      `);

      const rows = Array.isArray(result) ? result : (result as any).rows ?? [];
      return rows.map((row: any) => ({
        orgId: row.org_id,
        orgName: row.org_name,
        avgDeliveryHours: row.avg_delivery_hours ? Number(row.avg_delivery_hours) : null,
        completedTrips: row.completed_trips || 0,
      }));
    },
    {
      role: [...SENDER_ROLES],
    }
  )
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
      role: [...SENDER_ROLES],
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
      role: [...SENDER_ROLES],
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
      role: [...SENDER_ROLES],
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
      role: [...SENDER_ROLES],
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
      role: [...SENDER_ROLES],
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/plans/:id/broadcast',
    async ({ params, body, set, user }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }
      if (plan.status !== ConsignmentPlanStatus.ORDERED) {
        set.status = 400;
        return { error: 'Only ordered plans can be broadcast' };
      }

      const optimizationResult = plan.optimizationResult as {
        vehicles: Array<{
          vehicleTypeId: string;
          vehicleTypeCode: string;
          vehicleTypeName: string;
          quantity: number;
          costPerTrip: number;
        }>;
        totalCostIdr: number;
        totalCapacityKg: number;
        totalCapacityCbm: number;
        weightUtilizationPct: number;
        volumeUtilizationPct: number;
        vehicleCount: number;
      };

      const planDOs = await db
        .select()
        .from(deliveryOrders)
        .where(
          and(
            sql`${deliveryOrders.doNumber} like 'DO-CSG-%'`,
            eq(deliveryOrders.plantId, plan.plantId),
            eq(deliveryOrders.distributorId, plan.distributorId),
          ),
        )
        .orderBy(getSortOrder(deliveryOrders.createdAt, 'desc'))
        .limit(1);

      if (planDOs.length === 0) {
        set.status = 400;
        return { error: 'No delivery order found for this plan' };
      }

      const deliveryOrder = planDOs[0];

      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const brdCountResult = await db
        .select({ count: count() })
        .from(broadcastOrders)
        .where(sql`${broadcastOrders.broadcastCode} like ${'BRD-' + today + '%'}`);
      let seqNum = brdCountResult[0].count;

      const totalWeightKg = Number(plan.totalWeightKg);
      const totalVolumeCbm = Number(plan.totalVolumeCbm);
      const { vehicleCount } = optimizationResult;
      const slotWeight = totalWeightKg / vehicleCount;
      const slotVolume = totalVolumeCbm / vehicleCount;

      const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

      const broadcastInserts: Array<{
        broadcastCode: string;
        consignmentPlanId: string;
        deliveryOrderId: string;
        vehicleTypeId: string;
        vehicleTypeCode: string;
        vehicleTypeName: string;
        plantId: string;
        distributorId: string;
        category: string;
        weightKg: string;
        volumeCbm: string;
        deliveryDate: string;
        status: string;
        round: number;
        expiresAt: Date;
        createdBy: string;
      }> = [];

      for (const vehicle of optimizationResult.vehicles) {
        for (let i = 0; i < vehicle.quantity; i++) {
          seqNum++;
          const broadcastCode = `BRD-${today}-${String(seqNum).padStart(3, '0')}`;
          broadcastInserts.push({
            broadcastCode,
            consignmentPlanId: plan.id,
            deliveryOrderId: deliveryOrder.id,
            vehicleTypeId: vehicle.vehicleTypeId,
            vehicleTypeCode: vehicle.vehicleTypeCode,
            vehicleTypeName: vehicle.vehicleTypeName,
            plantId: plan.plantId,
            distributorId: plan.distributorId,
            category: plan.category,
            weightKg: slotWeight.toFixed(4),
            volumeCbm: slotVolume.toFixed(6),
            deliveryDate: body.deliveryDate,
            status: BroadcastOrderStatus.OPEN,
            round: 1,
            expiresAt,
            createdBy: user.id,
          });
        }
      }

      const created = await db
        .insert(broadcastOrders)
        .values(broadcastInserts)
        .returning();

      await db
        .update(consignmentPlans)
        .set({ status: ConsignmentPlanStatus.BROADCASTING, updatedAt: new Date() })
        .where(eq(consignmentPlans.id, params.id));

      set.status = 201;
      return { broadcastOrders: created, count: created.length };
    },
    {
      role: [...SENDER_ROLES],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        deliveryDate: t.String(),
      }),
    }
  )

  .post(
    '/plans/:id/dispatch',
    async ({ params, body, set, user }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }
      if (plan.status !== ConsignmentPlanStatus.ORDERED) {
        set.status = 400;
        return { error: 'Only ordered plans can be dispatched' };
      }

      const optimizationResult = plan.optimizationResult as {
        vehicles: Array<{
          vehicleTypeId: string;
          vehicleTypeCode: string;
          vehicleTypeName: string;
          quantity: number;
          costPerTrip: number;
        }>;
        vehicleCount: number;
      };

      // Build flat slot list from optimization result
      const slots: Array<{ slotIndex: number; vehicleTypeId: string; vehicleTypeCode: string; vehicleTypeName: string }> = [];
      let slotIdx = 0;
      for (const vehicle of optimizationResult.vehicles) {
        for (let i = 0; i < vehicle.quantity; i++) {
          slots.push({
            slotIndex: slotIdx,
            vehicleTypeId: vehicle.vehicleTypeId,
            vehicleTypeCode: vehicle.vehicleTypeCode,
            vehicleTypeName: vehicle.vehicleTypeName,
          });
          slotIdx++;
        }
      }

      // Validate vendorPriorities covers all slots
      const providedSlots = new Set(body.vendorPriorities.map((vp: any) => vp.slotIndex));
      for (const slot of slots) {
        if (!providedSlots.has(slot.slotIndex)) {
          set.status = 400;
          return { error: `Missing vendor priorities for slot ${slot.slotIndex}` };
        }
      }

      // Find the delivery order for this plan
      const planDOs = await db
        .select()
        .from(deliveryOrders)
        .where(
          and(
            sql`${deliveryOrders.doNumber} like 'DO-CSG-%'`,
            eq(deliveryOrders.plantId, plan.plantId),
            eq(deliveryOrders.distributorId, plan.distributorId),
          ),
        )
        .orderBy(getSortOrder(deliveryOrders.createdAt, 'desc'))
        .limit(1);

      if (planDOs.length === 0) {
        set.status = 400;
        return { error: 'No delivery order found for this plan' };
      }
      const deliveryOrder = planDOs[0];

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour
      const today = now.toISOString().slice(0, 10).replace(/-/g, '');

      // Get broadcast code sequence
      const brdCountResult = await db
        .select({ count: count() })
        .from(broadcastOrders)
        .where(sql`${broadcastOrders.broadcastCode} like ${'BRD-' + today + '%'}`);
      let seqNum = brdCountResult[0].count;

      const totalWeightKg = Number(plan.totalWeightKg);
      const totalVolumeCbm = Number(plan.totalVolumeCbm);
      const { vehicleCount } = optimizationResult;
      const slotWeight = totalWeightKg / vehicleCount;
      const slotVolume = totalVolumeCbm / vehicleCount;

      const createdQueues: any[] = [];
      const createdBroadcasts: any[] = [];

      for (const vp of body.vendorPriorities) {
        const slot = slots.find((s) => s.slotIndex === vp.slotIndex);
        if (!slot) continue;

        for (let priority = 0; priority < vp.vendors.length; priority++) {
          const vendorOrgId = vp.vendors[priority];
          const isFirst = priority === 0;

          // Create queue entry
          const [queueEntry] = await db
            .insert(broadcastQueues)
            .values({
              consignmentPlanId: plan.id,
              slotIndex: vp.slotIndex,
              vehicleTypeId: slot.vehicleTypeId,
              vendorOrgId,
              priority: priority + 1,
              status: isFirst ? BroadcastQueueStatus.ACTIVE : BroadcastQueueStatus.PENDING,
              activatedAt: isFirst ? now : null,
              expiresAt: isFirst ? expiresAt : null,
            })
            .returning();

          if (isFirst) {
            // Create broadcast order for first-priority vendor
            seqNum++;
            const broadcastCode = `BRD-${today}-${String(seqNum).padStart(3, '0')}`;

            const [broadcast] = await db
              .insert(broadcastOrders)
              .values({
                broadcastCode,
                consignmentPlanId: plan.id,
                deliveryOrderId: deliveryOrder.id,
                vehicleTypeId: slot.vehicleTypeId,
                vehicleTypeCode: slot.vehicleTypeCode,
                vehicleTypeName: slot.vehicleTypeName,
                plantId: plan.plantId,
                distributorId: plan.distributorId,
                category: plan.category,
                weightKg: slotWeight.toFixed(4),
                volumeCbm: slotVolume.toFixed(6),
                deliveryDate: body.deliveryDate,
                status: BroadcastOrderStatus.OPEN,
                round: 1,
                expiresAt,
                createdBy: user.id,
                slotIndex: vp.slotIndex,
                broadcastQueueId: queueEntry.id,
              })
              .returning();

            // Link broadcast order back to queue entry
            await db
              .update(broadcastQueues)
              .set({ broadcastOrderId: broadcast.id })
              .where(eq(broadcastQueues.id, queueEntry.id));

            createdBroadcasts.push(broadcast);
          }

          createdQueues.push(queueEntry);
        }
      }

      // Update plan status to broadcasting
      await db
        .update(consignmentPlans)
        .set({ status: ConsignmentPlanStatus.BROADCASTING, updatedAt: now })
        .where(eq(consignmentPlans.id, params.id));

      set.status = 201;
      return {
        queues: createdQueues,
        broadcastOrders: createdBroadcasts,
        totalSlots: slots.length,
      };
    },
    {
      role: [...SENDER_ROLES],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        deliveryDate: t.String(),
        vendorPriorities: t.Array(t.Object({
          slotIndex: t.Number(),
          vendors: t.Array(t.String()),
        })),
      }),
    }
  )

  .post(
    '/plans/:id/slots/:slotIndex/escalate',
    async ({ params, set, user }) => {
      const slotIndex = Number(params.slotIndex);

      // Find current active queue entry for this slot
      const [activeEntry] = await db
        .select()
        .from(broadcastQueues)
        .where(
          and(
            eq(broadcastQueues.consignmentPlanId, params.id),
            eq(broadcastQueues.slotIndex, slotIndex),
            eq(broadcastQueues.status, BroadcastQueueStatus.ACTIVE),
          ),
        );

      if (!activeEntry) {
        set.status = 400;
        return { error: 'No active queue entry found for this slot' };
      }

      // Mark current as skipped
      await db
        .update(broadcastQueues)
        .set({ status: BroadcastQueueStatus.SKIPPED })
        .where(eq(broadcastQueues.id, activeEntry.id));

      // Expire the corresponding broadcast order
      if (activeEntry.broadcastOrderId) {
        await db
          .update(broadcastOrders)
          .set({ status: BroadcastOrderStatus.EXPIRED, updatedAt: new Date() })
          .where(eq(broadcastOrders.id, activeEntry.broadcastOrderId));
      }

      // Find next pending entry
      const [nextEntry] = await db
        .select()
        .from(broadcastQueues)
        .where(
          and(
            eq(broadcastQueues.consignmentPlanId, params.id),
            eq(broadcastQueues.slotIndex, slotIndex),
            eq(broadcastQueues.status, BroadcastQueueStatus.PENDING),
          ),
        )
        .orderBy(broadcastQueues.priority)
        .limit(1);

      if (!nextEntry) {
        return { message: 'All vendors exhausted for this slot', slotIndex };
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);

      // Activate next entry
      await db
        .update(broadcastQueues)
        .set({
          status: BroadcastQueueStatus.ACTIVE,
          activatedAt: now,
          expiresAt,
        })
        .where(eq(broadcastQueues.id, nextEntry.id));

      // Find plan for context
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });

      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }

      // Find delivery order
      const planDOs = await db
        .select()
        .from(deliveryOrders)
        .where(
          and(
            sql`${deliveryOrders.doNumber} like 'DO-CSG-%'`,
            eq(deliveryOrders.plantId, plan.plantId),
            eq(deliveryOrders.distributorId, plan.distributorId),
          ),
        )
        .orderBy(getSortOrder(deliveryOrders.createdAt, 'desc'))
        .limit(1);

      // Create new broadcast order for next vendor
      const today = now.toISOString().slice(0, 10).replace(/-/g, '');
      const brdCountResult = await db
        .select({ count: count() })
        .from(broadcastOrders)
        .where(sql`${broadcastOrders.broadcastCode} like ${'BRD-' + today + '%'}`);
      const seqNum = brdCountResult[0].count + 1;
      const broadcastCode = `BRD-${today}-${String(seqNum).padStart(3, '0')}`;

      const totalWeightKg = Number(plan.totalWeightKg);
      const totalVolumeCbm = Number(plan.totalVolumeCbm);
      const optimResult = plan.optimizationResult as { vehicleCount: number };
      const slotWeight = totalWeightKg / optimResult.vehicleCount;
      const slotVolume = totalVolumeCbm / optimResult.vehicleCount;

      // Get vehicle type info
      const vehicleType = await db.query.vehicleTypes.findFirst({
        where: eq(vehicleTypes.id, nextEntry.vehicleTypeId),
      });

      const [broadcast] = await db
        .insert(broadcastOrders)
        .values({
          broadcastCode,
          consignmentPlanId: params.id,
          deliveryOrderId: planDOs[0]?.id || activeEntry.broadcastOrderId!,
          vehicleTypeId: nextEntry.vehicleTypeId,
          vehicleTypeCode: vehicleType?.code || '',
          vehicleTypeName: vehicleType?.name || '',
          plantId: plan.plantId,
          distributorId: plan.distributorId,
          category: plan.category,
          weightKg: slotWeight.toFixed(4),
          volumeCbm: slotVolume.toFixed(6),
          deliveryDate: now.toISOString().split('T')[0],
          status: BroadcastOrderStatus.OPEN,
          round: 1,
          expiresAt,
          createdBy: user.id,
          slotIndex,
          broadcastQueueId: nextEntry.id,
        })
        .returning();

      // Link broadcast to queue entry
      await db
        .update(broadcastQueues)
        .set({ broadcastOrderId: broadcast.id })
        .where(eq(broadcastQueues.id, nextEntry.id));

      return {
        message: 'Escalated to next vendor',
        slotIndex,
        nextVendorOrgId: nextEntry.vendorOrgId,
        nextPriority: nextEntry.priority,
        broadcastOrder: broadcast,
      };
    },
    {
      role: [...SENDER_ROLES],
      params: t.Object({ id: t.String(), slotIndex: t.String() }),
    }
  )
  .get(
    '/plans/:id/dispatch-status',
    async ({ params, set }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }

      const queues = await db
        .select({
          id: broadcastQueues.id,
          slotIndex: broadcastQueues.slotIndex,
          vehicleTypeId: broadcastQueues.vehicleTypeId,
          vendorOrgId: broadcastQueues.vendorOrgId,
          vendorOrgName: organizations.name,
          priority: broadcastQueues.priority,
          status: broadcastQueues.status,
          broadcastOrderId: broadcastQueues.broadcastOrderId,
          activatedAt: broadcastQueues.activatedAt,
          expiresAt: broadcastQueues.expiresAt,
        })
        .from(broadcastQueues)
        .leftJoin(organizations, eq(broadcastQueues.vendorOrgId, organizations.id))
        .where(eq(broadcastQueues.consignmentPlanId, params.id))
        .orderBy(broadcastQueues.slotIndex, broadcastQueues.priority);

      // Get vehicle type names for each slot
      const vehicleTypeIds = [...new Set(queues.map((q) => q.vehicleTypeId))];
      const vtRows = vehicleTypeIds.length > 0
        ? await db.select().from(vehicleTypes).where(inArray(vehicleTypes.id, vehicleTypeIds))
        : [];
      const vtMap = new Map(vtRows.map((vt) => [vt.id, vt]));

      // Group by slot
      const slotMap = new Map<number, any[]>();
      for (const q of queues) {
        const slot = slotMap.get(q.slotIndex) || [];
        slot.push({
          ...q,
          vehicleTypeName: vtMap.get(q.vehicleTypeId)?.name || '',
          vehicleTypeCode: vtMap.get(q.vehicleTypeId)?.code || '',
        });
        slotMap.set(q.slotIndex, slot);
      }

      const slots = Array.from(slotMap.entries()).map(([slotIndex, entries]) => ({
        slotIndex,
        vehicleTypeName: entries[0]?.vehicleTypeName || '',
        vehicleTypeCode: entries[0]?.vehicleTypeCode || '',
        entries,
      }));

      return {
        planId: plan.id,
        planCode: plan.planCode,
        planStatus: plan.status,
        slots,
      };
    },
    {
      role: [...SENDER_ROLES],
      params: t.Object({ id: t.String() }),
    }
  );
