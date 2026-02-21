import { and, eq, lt, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import { allocations } from '@wmt/db';

const EXPIRY_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const EXPIRY_HOURS = 24;

/**
 * Mark pending allocations older than 24h as expired.
 */
async function expirePendingAllocations() {
  try {
    const cutoff = new Date(Date.now() - EXPIRY_HOURS * 60 * 60 * 1000);

    const result = await db
      .update(allocations)
      .set({
        status: 'expired',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(allocations.status, 'pending'),
          lt(allocations.createdAt, cutoff),
        ),
      )
      .returning({ id: allocations.id });

    if (result.length > 0) {
      console.log(`[Cron] Expired ${result.length} pending allocations`);
    }
  } catch (err) {
    console.error('[Cron] Allocation expiry error:', err);
  }
}

export function startAllocationExpiryCron() {
  console.log('[Cron] Allocation expiry cron started (every 5 min)');
  setInterval(expirePendingAllocations, EXPIRY_INTERVAL_MS);
  // Run once on startup
  expirePendingAllocations();
}
