import { and, eq, lt } from 'drizzle-orm';
import { db } from '@wmt/db';
import { broadcastOrders } from '@wmt/db';
import { BroadcastOrderStatus } from '@wmt/shared';
import { logger } from '../lib/logger';

const EXPIRY_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

async function processExpiredBroadcastOrders() {
  try {
    const now = new Date();

    await db.transaction(async (tx) => {
      // 1. Expire unclaimed open orders past their expires_at
      const expiredOpen = await tx
        .update(broadcastOrders)
        .set({ status: BroadcastOrderStatus.EXPIRED, updatedAt: now })
        .where(
          and(
            eq(broadcastOrders.status, BroadcastOrderStatus.OPEN),
            lt(broadcastOrders.expiresAt, now),
          ),
        )
        .returning();

      // 2. Expire claimed orders past their details_deadline
      const expiredClaimed = await tx
        .update(broadcastOrders)
        .set({ status: BroadcastOrderStatus.EXPIRED, updatedAt: now })
        .where(
          and(
            eq(broadcastOrders.status, BroadcastOrderStatus.CLAIMED),
            lt(broadcastOrders.detailsDeadline, now),
          ),
        )
        .returning();

      // 3. Rebroadcast all expired orders
      const allExpired = [...expiredOpen, ...expiredClaimed];
      for (const order of allExpired) {
        await tx
          .update(broadcastOrders)
          .set({
            status: BroadcastOrderStatus.OPEN,
            claimedByOrgId: null,
            claimedByUserId: null,
            claimedAt: null,
            detailsDeadline: null,
            round: order.round + 1,
            expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
            updatedAt: now,
          })
          .where(eq(broadcastOrders.id, order.id));
      }

      if (allExpired.length > 0) {
        logger.info('Rebroadcast expired broadcast orders', {
          total: allExpired.length,
          unclaimed: expiredOpen.length,
          unconfirmed: expiredClaimed.length,
        });
      }
    });
  } catch (err) {
    logger.error('Broadcast order expiry error', { error: (err as Error).message });
  }
}

export function startBroadcastOrderExpiryCron() {
  logger.info('Broadcast order expiry cron started', { intervalMs: EXPIRY_INTERVAL_MS });
  setInterval(processExpiredBroadcastOrders, EXPIRY_INTERVAL_MS);
  processExpiredBroadcastOrders();
}
