import { and, eq, lt, count, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import { broadcastQueues, broadcastOrders, consignmentPlans, vehicleTypes, deliveryOrders } from '@wmt/db';
import { BroadcastQueueStatus, BroadcastOrderStatus, ConsignmentPlanStatus } from '@wmt/shared';
import { logger } from '../lib/logger';

const ESCALATION_INTERVAL_MS = 60 * 1000; // 1 minute

async function processQueueEscalation() {
  try {
    const now = new Date();

    // Find all active queue entries that have expired
    const expiredEntries = await db
      .select()
      .from(broadcastQueues)
      .where(
        and(
          eq(broadcastQueues.status, BroadcastQueueStatus.ACTIVE),
          lt(broadcastQueues.expiresAt, now),
        ),
      );

    if (expiredEntries.length === 0) return;

    logger.info('Processing expired broadcast queue entries', { count: expiredEntries.length });

    for (const entry of expiredEntries) {
      // Mark as expired
      await db
        .update(broadcastQueues)
        .set({ status: BroadcastQueueStatus.EXPIRED })
        .where(eq(broadcastQueues.id, entry.id));

      // Expire the corresponding broadcast order
      if (entry.broadcastOrderId) {
        await db
          .update(broadcastOrders)
          .set({ status: BroadcastOrderStatus.EXPIRED, updatedAt: now })
          .where(eq(broadcastOrders.id, entry.broadcastOrderId));
      }

      // Find next pending entry for the same slot
      const [nextEntry] = await db
        .select()
        .from(broadcastQueues)
        .where(
          and(
            eq(broadcastQueues.consignmentPlanId, entry.consignmentPlanId),
            eq(broadcastQueues.slotIndex, entry.slotIndex),
            eq(broadcastQueues.status, BroadcastQueueStatus.PENDING),
          ),
        )
        .orderBy(broadcastQueues.priority)
        .limit(1);

      if (nextEntry) {
        const expiresAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour

        // Activate next entry
        await db
          .update(broadcastQueues)
          .set({
            status: BroadcastQueueStatus.ACTIVE,
            activatedAt: now,
            expiresAt,
          })
          .where(eq(broadcastQueues.id, nextEntry.id));

        // Load plan for context
        const plan = await db.query.consignmentPlans.findFirst({
          where: eq(consignmentPlans.id, entry.consignmentPlanId),
        });

        if (!plan) continue;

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
          .orderBy(sql`${deliveryOrders.createdAt} desc`)
          .limit(1);

        if (planDOs.length === 0) continue;

        // Get vehicle type info
        const vehicleType = await db.query.vehicleTypes.findFirst({
          where: eq(vehicleTypes.id, nextEntry.vehicleTypeId),
        });

        // Generate broadcast code
        const today = now.toISOString().slice(0, 10).replace(/-/g, '');
        const brdCountResult = await db
          .select({ count: count() })
          .from(broadcastOrders)
          .where(sql`${broadcastOrders.broadcastCode} like ${'BRD-' + today + '%'}`);
        const seqNum = brdCountResult[0].count + 1;
        const broadcastCode = `BRD-${today}-${String(seqNum).padStart(3, '0')}`;

        const optimResult = plan.optimizationResult as { vehicleCount: number };
        const slotWeight = Number(plan.totalWeightKg) / optimResult.vehicleCount;
        const slotVolume = Number(plan.totalVolumeCbm) / optimResult.vehicleCount;

        // Create new broadcast order
        const [broadcast] = await db
          .insert(broadcastOrders)
          .values({
            broadcastCode,
            consignmentPlanId: plan.id,
            deliveryOrderId: planDOs[0].id,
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
            createdBy: plan.createdBy,
            slotIndex: nextEntry.slotIndex,
            broadcastQueueId: nextEntry.id,
          })
          .returning();

        // Link broadcast to queue entry
        await db
          .update(broadcastQueues)
          .set({ broadcastOrderId: broadcast.id })
          .where(eq(broadcastQueues.id, nextEntry.id));

        logger.info('Escalated broadcast queue', {
          planId: plan.id,
          slotIndex: entry.slotIndex,
          fromPriority: entry.priority,
          toPriority: nextEntry.priority,
          vendorOrgId: nextEntry.vendorOrgId,
        });
      } else {
        logger.warn('All vendors exhausted for slot', {
          planId: entry.consignmentPlanId,
          slotIndex: entry.slotIndex,
        });
      }
    }

    // Check if any plans now have all slots confirmed
    const planIds = [...new Set(expiredEntries.map((e) => e.consignmentPlanId))];
    for (const planId of planIds) {
      const [pendingOrActive] = await db
        .select({ count: count() })
        .from(broadcastQueues)
        .where(
          and(
            eq(broadcastQueues.consignmentPlanId, planId),
            sql`${broadcastQueues.status} IN ('pending', 'active')`,
          ),
        );

      const [confirmedCount] = await db
        .select({ count: count() })
        .from(broadcastQueues)
        .where(
          and(
            eq(broadcastQueues.consignmentPlanId, planId),
            eq(broadcastQueues.status, BroadcastQueueStatus.CONFIRMED),
          ),
        );

      if (pendingOrActive.count === 0 && confirmedCount.count > 0) {
        await db
          .update(consignmentPlans)
          .set({ status: ConsignmentPlanStatus.FULFILLED, updatedAt: now })
          .where(eq(consignmentPlans.id, planId));

        logger.info('Consignment plan fulfilled', { planId });
      }
    }
  } catch (err) {
    logger.error('Broadcast queue escalation error', { error: (err as Error).message });
  }
}

export function startBroadcastQueueEscalationCron() {
  logger.info('Broadcast queue escalation cron started', { intervalMs: ESCALATION_INTERVAL_MS });
  setInterval(processQueueEscalation, ESCALATION_INTERVAL_MS);
  processQueueEscalation();
}
