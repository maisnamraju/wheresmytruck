# Cascading Vendor Dispatch Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace simultaneous vendor broadcasting with priority-based cascading dispatch — each vehicle slot gets a ranked vendor queue with 1-hour auto-escalation.

**Architecture:** New `broadcast_queues` table stores vendor priority per vehicle slot. Only one `broadcast_order` is active per slot at a time. A cron job escalates to the next vendor on timeout. The frontend adds a vendor selection UI with drag-reorder and a dispatch status view with countdown timers.

**Tech Stack:** Drizzle ORM (PostgreSQL), Elysia API, React + TanStack Query, Zod validation, shadcn/ui

---

### Task 1: Add BroadcastQueueStatus constant to shared package

**Files:**
- Modify: `packages/shared/src/constants.ts:127-133`

**Step 1: Add the new status constant**

In `packages/shared/src/constants.ts`, add after `BroadcastOrderStatus` (after line 133):

```typescript
export const BroadcastQueueStatus = {
  PENDING: 'pending',
  ACTIVE: 'active',
  EXPIRED: 'expired',
  SKIPPED: 'skipped',
  CONFIRMED: 'confirmed',
} as const;
export type BroadcastQueueStatus = (typeof BroadcastQueueStatus)[keyof typeof BroadcastQueueStatus];
```

**Step 2: Export from shared index**

In `packages/shared/src/index.ts`, add `BroadcastQueueStatus` to the constants export block (line 18, after `BroadcastOrderStatus`):

```typescript
  BroadcastQueueStatus,
```

**Step 3: Commit**

```bash
git add packages/shared/src/constants.ts packages/shared/src/index.ts
git commit -m "feat: add BroadcastQueueStatus constant"
```

---

### Task 2: Add dispatch Zod schema to shared package

**Files:**
- Modify: `packages/shared/src/schemas/consignment.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/shared/src/types/index.ts`

**Step 1: Add dispatch schema**

In `packages/shared/src/schemas/consignment.ts`, add after `createConsignmentPlanSchema`:

```typescript
export const dispatchConsignmentPlanSchema = z.object({
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vendorPriorities: z.array(z.object({
    slotIndex: z.number().int().min(0),
    vendors: z.array(z.string().uuid()).min(1),
  })).min(1),
});
```

**Step 2: Export from shared index**

In `packages/shared/src/index.ts`, update the consignment export block (around line 73-75) to include `dispatchConsignmentPlanSchema`:

```typescript
export {
  consignmentCalculateSchema,
  createConsignmentPlanSchema,
  dispatchConsignmentPlanSchema,
} from './schemas/consignment.js';
```

**Step 3: Add type export**

In `packages/shared/src/types/index.ts`, update the consignment types section (around line 88-90):

```typescript
import type { consignmentCalculateSchema, createConsignmentPlanSchema, dispatchConsignmentPlanSchema } from '../schemas/consignment.js';
export type ConsignmentCalculateInput = z.infer<typeof consignmentCalculateSchema>;
export type CreateConsignmentPlanInput = z.infer<typeof createConsignmentPlanSchema>;
export type DispatchConsignmentPlanInput = z.infer<typeof dispatchConsignmentPlanSchema>;
```

Also add `DispatchConsignmentPlanInput` to the type exports in `packages/shared/src/index.ts` (around line 114):

```typescript
  DispatchConsignmentPlanInput,
```

**Step 4: Commit**

```bash
git add packages/shared/src/schemas/consignment.ts packages/shared/src/index.ts packages/shared/src/types/index.ts
git commit -m "feat: add dispatchConsignmentPlanSchema"
```

---

### Task 3: Create broadcast_queues database schema

**Files:**
- Create: `packages/db/src/schema/broadcast-queues.ts`
- Modify: `packages/db/src/schema/index.ts`

**Step 1: Create the schema file**

Create `packages/db/src/schema/broadcast-queues.ts`:

```typescript
import { pgTable, uuid, varchar, integer, timestamp, index, unique } from 'drizzle-orm/pg-core';
import { consignmentPlans } from './consignment-plans';
import { vehicleTypes } from './vehicle-types';
import { organizations } from './organizations';
import { broadcastOrders } from './broadcast-orders';

export const broadcastQueues = pgTable(
  'broadcast_queues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    consignmentPlanId: uuid('consignment_plan_id')
      .references(() => consignmentPlans.id)
      .notNull(),
    slotIndex: integer('slot_index').notNull(),
    vehicleTypeId: uuid('vehicle_type_id')
      .references(() => vehicleTypes.id)
      .notNull(),
    vendorOrgId: uuid('vendor_org_id')
      .references(() => organizations.id)
      .notNull(),
    priority: integer('priority').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    broadcastOrderId: uuid('broadcast_order_id').references(() => broadcastOrders.id),
    activatedAt: timestamp('activated_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    unique('broadcast_queues_plan_slot_priority_uniq').on(
      table.consignmentPlanId,
      table.slotIndex,
      table.priority,
    ),
    index('broadcast_queues_status_idx').on(table.status),
    index('broadcast_queues_expires_at_idx').on(table.expiresAt),
    index('broadcast_queues_consignment_plan_id_idx').on(table.consignmentPlanId),
  ],
);
```

**Step 2: Add slotIndex and broadcastQueueId to broadcast_orders**

In `packages/db/src/schema/broadcast-orders.ts`, add two new columns to the `broadcastOrders` table definition. After the `round` column (around the `round: integer('round')` line), add:

```typescript
    slotIndex: integer('slot_index'),
    broadcastQueueId: uuid('broadcast_queue_id'),
```

Note: We use a plain `uuid` without a FK reference here to avoid circular imports (broadcast-queues references broadcast-orders, and vice versa).

**Step 3: Export from schema index**

In `packages/db/src/schema/index.ts`, add:

```typescript
export { broadcastQueues } from './broadcast-queues';
```

**Step 4: Generate and run migration**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run db:generate
bun run db:migrate
```

**Step 5: Commit**

```bash
git add packages/db/src/schema/broadcast-queues.ts packages/db/src/schema/broadcast-orders.ts packages/db/src/schema/index.ts packages/db/drizzle/
git commit -m "feat: add broadcast_queues schema and slotIndex to broadcast_orders"
```

---

### Task 4: Add vendor average delivery time API endpoint

**Files:**
- Modify: `apps/api/src/routes/consignment.ts`

**Step 1: Add the GET /consignment/vendors endpoint**

At the top of `apps/api/src/routes/consignment.ts`, add these imports (alongside existing imports):

```typescript
import { organizations, trips, deliveryStatuses } from '@wmt/db';
```

Then add this new endpoint to the route chain. Add it **before** the first `.post('/calculate', ...)` call (after `.use(jwtPlugin)` on line 15, before line 16). Insert:

```typescript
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

      return result.rows.map((row: any) => ({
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
```

**Step 2: Verify the app compiles**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run typecheck
```

**Step 3: Commit**

```bash
git add apps/api/src/routes/consignment.ts
git commit -m "feat: add GET /consignment/vendors endpoint for avg delivery times"
```

---

### Task 5: Add POST /consignment/plans/:id/dispatch endpoint

**Files:**
- Modify: `apps/api/src/routes/consignment.ts`

**Step 1: Add imports**

At the top of `apps/api/src/routes/consignment.ts`, ensure these imports exist:

```typescript
import { broadcastQueues } from '@wmt/db';
import { BroadcastQueueStatus, BroadcastOrderStatus } from '@wmt/shared';
```

The `broadcastOrders` and `consignmentPlans` imports should already be there.

**Step 2: Add the dispatch endpoint**

Add this new endpoint at the end of the route chain in `consignment.ts` (after the existing `/plans/:id/broadcast` endpoint, before the final `;`):

```typescript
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
```

**Step 3: Verify compilation**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run typecheck
```

**Step 4: Commit**

```bash
git add apps/api/src/routes/consignment.ts
git commit -m "feat: add POST /consignment/plans/:id/dispatch endpoint"
```

---

### Task 6: Add escalation and dispatch-status endpoints

**Files:**
- Modify: `apps/api/src/routes/consignment.ts`

**Step 1: Add manual escalation endpoint**

Add after the `/dispatch` endpoint:

```typescript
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

      const slot = nextEntry;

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
```

**Step 2: Add dispatch status endpoint**

Add after the escalation endpoint:

```typescript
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
  )
```

**Step 3: Verify compilation**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run typecheck
```

**Step 4: Commit**

```bash
git add apps/api/src/routes/consignment.ts
git commit -m "feat: add escalation and dispatch-status endpoints"
```

---

### Task 7: Create broadcast queue escalation cron job

**Files:**
- Create: `apps/api/src/cron/broadcast-queue-escalation.ts`
- Modify: `apps/api/src/index.ts:29,82-83`

**Step 1: Create the cron file**

Create `apps/api/src/cron/broadcast-queue-escalation.ts`:

```typescript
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

      // If no pending/active entries and at least one confirmed, check fulfillment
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
```

**Step 2: Register the cron in the API entry point**

In `apps/api/src/index.ts`, add the import (after line 29):

```typescript
import { startBroadcastQueueEscalationCron } from './cron/broadcast-queue-escalation';
```

Then add the cron start call (after line 83):

```typescript
startBroadcastQueueEscalationCron();
```

**Step 3: Verify compilation**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run typecheck
```

**Step 4: Commit**

```bash
git add apps/api/src/cron/broadcast-queue-escalation.ts apps/api/src/index.ts
git commit -m "feat: add broadcast queue escalation cron job (1-min interval)"
```

---

### Task 8: Update broadcast-orders confirm to mark queue entry as confirmed

**Files:**
- Modify: `apps/api/src/routes/broadcast-orders.ts:220-336`

**Step 1: Add imports**

At the top of `apps/api/src/routes/broadcast-orders.ts`, add:

```typescript
import { broadcastQueues } from '@wmt/db';
import { BroadcastQueueStatus } from '@wmt/shared';
```

**Step 2: Update the confirm endpoint**

In the `POST /:id/confirm` handler (around line 258 where the broadcast order status is updated to CONFIRMED), add after the `updatedOrder` assignment and before the allocation creation (around line 259):

```typescript
      // If this broadcast order came from a queue, mark the queue entry as confirmed
      if (updatedOrder.broadcastQueueId) {
        await db
          .update(broadcastQueues)
          .set({ status: BroadcastQueueStatus.CONFIRMED })
          .where(eq(broadcastQueues.id, updatedOrder.broadcastQueueId));
      }
```

**Step 3: Update the fulfillment check**

The existing fulfillment check at line 311-327 needs to also check broadcast_queues. Replace the existing check with:

```typescript
      // Check if ALL broadcast orders for this consignment plan are now confirmed
      // For queued dispatches, check the queue status instead
      const hasQueues = await db
        .select({ count: count() })
        .from(broadcastQueues)
        .where(eq(broadcastQueues.consignmentPlanId, order.consignmentPlanId));

      let allFulfilled = false;

      if (hasQueues[0].count > 0) {
        // Queue-based dispatch: check if every slot has a confirmed entry
        const [pendingOrActive] = await db
          .select({ count: count() })
          .from(broadcastQueues)
          .where(
            and(
              eq(broadcastQueues.consignmentPlanId, order.consignmentPlanId),
              sql`${broadcastQueues.status} IN ('pending', 'active')`,
            ),
          );
        allFulfilled = pendingOrActive.count === 0;
      } else {
        // Legacy: all broadcast orders must be confirmed
        const [pendingCount] = await db
          .select({ count: count() })
          .from(broadcastOrders)
          .where(
            and(
              eq(broadcastOrders.consignmentPlanId, order.consignmentPlanId),
              ne(broadcastOrders.status, BroadcastOrderStatus.CONFIRMED),
            ),
          );
        allFulfilled = pendingCount.count === 0;
      }

      if (allFulfilled) {
        await db
          .update(consignmentPlans)
          .set({ status: ConsignmentPlanStatus.FULFILLED, updatedAt: new Date() })
          .where(eq(consignmentPlans.id, order.consignmentPlanId));
      }
```

**Step 3: Verify compilation**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run typecheck
```

**Step 4: Commit**

```bash
git add apps/api/src/routes/broadcast-orders.ts
git commit -m "feat: update broadcast confirm to mark queue entry as confirmed"
```

---

### Task 9: Add seed data for vendor dispatch QA

**Files:**
- Modify: `packages/db/src/seed.ts`

**Step 1: Add two more transporter organizations**

In `packages/db/src/seed.ts`, expand the organizations insert (around line 52-72). Add two more transporter organizations to the values array, after the Maersk entry:

```typescript
      {
        name: 'PT Jalur Cepat Logistik',
        type: 'transporter',
        code: 'JCL',
        isActive: true,
      },
      {
        name: 'PT Angkutan Baru Indonesia',
        type: 'transporter',
        code: 'ABI',
        isActive: true,
      },
```

Update the destructuring to capture these new orgs:

```typescript
const [ffi, maersk, distJktOrg, jclOrg, abiOrg] = await db
```

**Step 2: Add users for new transporter orgs**

After the existing users insert, add:

```typescript
  // Users for additional transporters
  const [jclManager] = await db
    .insert(users)
    .values([
      {
        email: 'manager@jcl.co.id',
        passwordHash,
        name: 'Manager JCL',
        role: 'transporter_manager',
        organizationId: jclOrg.id,
        phone: '+6281234567897',
      },
      {
        email: 'manager@abi.co.id',
        passwordHash,
        name: 'Manager ABI',
        role: 'transporter_manager',
        organizationId: abiOrg.id,
        phone: '+6281234567898',
      },
    ])
    .returning();

  console.log('Additional transporter users seeded');
```

**Step 3: Add historical trips and delivery statuses for avg delivery time**

After the existing delivery statuses and before POD Documents, add:

```typescript
  // --- Historical trips for vendor avg delivery time calculation ---
  console.log('Seeding historical trip data for vendor delivery times...');

  // Helper to create completed trip with delivery status
  async function seedCompletedTrip(
    orgId: string,
    driverId: string,
    doId: string,
    entranceTime: Date,
    completedTime: Date,
    index: number,
  ) {
    const code = `TRIP-HIST${String(index).padStart(4, '0')}`;
    const [trip] = await db
      .insert(trips)
      .values({
        tripCode: code,
        transporterOrgId: orgId,
        driverId,
        status: 'completed',
      })
      .returning();

    await db.insert(tripOrders).values({ tripId: trip.id, deliveryOrderId: doId });

    await db.insert(deliveryStatuses).values({
      tripId: trip.id,
      deliveryOrderId: doId,
      currentStatus: 'completed',
      entranceMdcAt: entranceTime,
      entranceMdcBy: driverId,
      completedAt: completedTime,
    });

    return trip;
  }

  // Maersk: 10 completed trips, avg ~20 hours
  for (let i = 0; i < 10; i++) {
    const entrance = new Date(Date.now() - (30 - i) * 86400000); // spread over last 30 days
    const completed = new Date(entrance.getTime() + (18 + Math.random() * 4) * 3600000); // 18-22 hours
    await seedCompletedTrip(maersk.id, transporterDriver.id, do1.id, entrance, completed, i + 1);
  }

  // JCL: 15 completed trips, avg ~16 hours (fast)
  for (let i = 0; i < 15; i++) {
    const entrance = new Date(Date.now() - (30 - i) * 86400000);
    const completed = new Date(entrance.getTime() + (14 + Math.random() * 4) * 3600000); // 14-18 hours
    await seedCompletedTrip(jclOrg.id, jclManager.id, do2.id, entrance, completed, 100 + i);
  }

  // ABI: 0 completed trips (new vendor, no data)
  console.log('  Historical trips seeded (Maersk: 10, JCL: 15, ABI: 0)');
```

**Step 4: Add broadcastQueues to the delete cleanup**

At the top of the seed function where tables are deleted (around line 28), add before `await db.delete(broadcastOrders)`:

```typescript
  await db.delete(broadcastQueues);
```

And add the import:

```typescript
import { broadcastQueues } from './schema';
```

**Step 5: Run seed**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run db:seed
```

**Step 6: Commit**

```bash
git add packages/db/src/seed.ts
git commit -m "feat: add seed data for vendor dispatch QA (3 transporter orgs, historical trips)"
```

---

### Task 10: Update frontend — add vendor selection UI to KonsinyasiTab

**Files:**
- Modify: `apps/web/src/pages/perencanaan.tsx`

**Step 1: Add new types**

At the top of the file (around line 143, after `CalculateResponse` interface), add:

```typescript
interface VendorInfo {
  orgId: string;
  orgName: string;
  avgDeliveryHours: number | null;
  completedTrips: number;
}

interface DispatchSlotEntry {
  id: string;
  slotIndex: number;
  vendorOrgId: string;
  vendorOrgName: string;
  priority: number;
  status: string;
  broadcastOrderId: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  vehicleTypeName: string;
  vehicleTypeCode: string;
}

interface DispatchSlot {
  slotIndex: number;
  vehicleTypeName: string;
  vehicleTypeCode: string;
  entries: DispatchSlotEntry[];
}

interface DispatchStatusResponse {
  planId: string;
  planCode: string;
  planStatus: string;
  slots: DispatchSlot[];
}
```

**Step 2: Add new state variables to KonsinyasiTab**

In the `KonsinyasiTab` function (around line 513, after `showBroadcastSuccess` state), add:

```typescript
  const [showVendorSelection, setShowVendorSelection] = useState(false);
  const [vendorPriorities, setVendorPriorities] = useState<Record<number, string[]>>({});
  const [showDispatchStatus, setShowDispatchStatus] = useState(false);
  const [dispatchDate, setDispatchDate] = useState(new Date().toISOString().split('T')[0]);
```

**Step 3: Add vendor query**

After the `distributorsData` query (around line 532), add:

```typescript
  const { data: vendorsData } = useQuery({
    queryKey: ['consignment-vendors'],
    queryFn: () => api.get<VendorInfo[]>('/consignment/vendors'),
    enabled: showVendorSelection,
  });

  const { data: dispatchStatus, refetch: refetchDispatchStatus } = useQuery({
    queryKey: ['dispatch-status', savedPlanId],
    queryFn: () => api.get<DispatchStatusResponse>(`/consignment/plans/${savedPlanId}/dispatch-status`),
    enabled: showDispatchStatus && !!savedPlanId,
    refetchInterval: 30000, // Poll every 30 seconds
  });
```

**Step 4: Add dispatch mutation**

After the `broadcastMutation` (around line 583), add:

```typescript
  const dispatchMutation = useMutation({
    mutationFn: (data: {
      planId: string;
      deliveryDate: string;
      vendorPriorities: Array<{ slotIndex: number; vendors: string[] }>;
    }) =>
      api.post(`/consignment/plans/${data.planId}/dispatch`, {
        deliveryDate: data.deliveryDate,
        vendorPriorities: data.vendorPriorities,
      }),
    onSuccess: () => {
      setShowVendorSelection(false);
      setShowDispatchStatus(true);
      queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
    },
  });

  const escalateMutation = useMutation({
    mutationFn: (data: { planId: string; slotIndex: number }) =>
      api.post(`/consignment/plans/${data.planId}/slots/${data.slotIndex}/escalate`, {}),
    onSuccess: () => {
      refetchDispatchStatus();
    },
  });
```

**Step 5: Add helper functions**

After `const formatIdr = ...` (around line 635), add:

```typescript
  const vendors = vendorsData || [];

  // Build flat slot list from selected recommendation
  const getSlots = () => {
    if (!recommendations || selectedRecIndex === null) return [];
    const rec = recommendations.recommendations[selectedRecIndex];
    const result: Array<{ slotIndex: number; vehicleTypeName: string; vehicleTypeCode: string }> = [];
    let idx = 0;
    for (const v of rec.vehicles) {
      for (let i = 0; i < v.quantity; i++) {
        result.push({ slotIndex: idx, vehicleTypeName: v.vehicleTypeName, vehicleTypeCode: v.vehicleTypeCode });
        idx++;
      }
    }
    return result;
  };

  const handleMoveVendor = (slotIndex: number, fromIndex: number, direction: 'up' | 'down') => {
    setVendorPriorities((prev) => {
      const list = [...(prev[slotIndex] || [])];
      const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
      if (toIndex < 0 || toIndex >= list.length) return prev;
      [list[fromIndex], list[toIndex]] = [list[toIndex], list[fromIndex]];
      return { ...prev, [slotIndex]: list };
    });
  };

  const handleToggleVendor = (slotIndex: number, vendorOrgId: string) => {
    setVendorPriorities((prev) => {
      const list = prev[slotIndex] || [];
      if (list.includes(vendorOrgId)) {
        return { ...prev, [slotIndex]: list.filter((id) => id !== vendorOrgId) };
      } else {
        return { ...prev, [slotIndex]: [...list, vendorOrgId] };
      }
    });
  };

  const initVendorPriorities = () => {
    const slots = getSlots();
    const defaultOrder = vendors
      .sort((a, b) => {
        if (a.avgDeliveryHours === null && b.avgDeliveryHours === null) return 0;
        if (a.avgDeliveryHours === null) return 1;
        if (b.avgDeliveryHours === null) return -1;
        return a.avgDeliveryHours - b.avgDeliveryHours;
      })
      .map((v) => v.orgId);
    const priorities: Record<number, string[]> = {};
    for (const slot of slots) {
      priorities[slot.slotIndex] = [...defaultOrder];
    }
    setVendorPriorities(priorities);
    setShowVendorSelection(true);
  };

  const handleDispatch = () => {
    if (!savedPlanId) return;
    const priorities = Object.entries(vendorPriorities)
      .filter(([, vendors]) => vendors.length > 0)
      .map(([slotIndex, vendorList]) => ({
        slotIndex: Number(slotIndex),
        vendors: vendorList,
      }));
    dispatchMutation.mutate({
      planId: savedPlanId,
      deliveryDate: dispatchDate,
      vendorPriorities: priorities,
    });
  };

  const getTimeRemaining = (expiresAt: string | null) => {
    if (!expiresAt) return '';
    const remaining = new Date(expiresAt).getTime() - Date.now();
    if (remaining <= 0) return 'Expired';
    const minutes = Math.floor(remaining / 60000);
    return `${minutes} min`;
  };
```

**Step 6: Replace the broadcast section in the JSX**

Replace the entire block from line 894 (`{confirmMutation.isSuccess && !showBroadcastSuccess && (`) through line 945 (`)}`) with the new vendor selection and dispatch status UI:

```tsx
            {/* Vendor Selection UI (after confirm) */}
            {confirmMutation.isSuccess && !showVendorSelection && !showDispatchStatus && !showBroadcastSuccess && (
              <Card className="border-green-200 bg-green-50">
                <CardContent className="pt-4 space-y-3">
                  <div className="text-sm text-green-800 font-medium">
                    Delivery order created successfully!
                  </div>
                  <Button
                    onClick={initVendorPriorities}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    <Radio className="mr-2 h-4 w-4" />
                    Select Vendors & Dispatch
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Vendor Priority Selection */}
            {showVendorSelection && (
              <Card>
                <CardContent className="pt-4 space-y-4">
                  <h3 className="text-sm font-semibold">Dispatch to Vendors</h3>
                  <p className="text-xs text-muted-foreground">
                    Set vendor priority for each vehicle slot. The order will go to the
                    first vendor; if they don't confirm within 1 hour, it auto-escalates to
                    the next.
                  </p>

                  {getSlots().map((slot) => (
                    <div key={slot.slotIndex} className="border rounded-md p-3 space-y-2">
                      <div className="text-sm font-medium">
                        Slot {slot.slotIndex + 1}: {slot.vehicleTypeName}
                      </div>
                      <div className="space-y-1">
                        {(vendorPriorities[slot.slotIndex] || []).map((vendorId, idx) => {
                          const vendor = vendors.find((v) => v.orgId === vendorId);
                          if (!vendor) return null;
                          return (
                            <div
                              key={vendorId}
                              className="flex items-center justify-between bg-gray-50 rounded px-2 py-1.5 text-sm"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-muted-foreground w-5">
                                  {idx + 1}
                                </span>
                                <span>{vendor.orgName}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">
                                  {vendor.avgDeliveryHours
                                    ? `${vendor.avgDeliveryHours}h avg`
                                    : 'No data'}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  ({vendor.completedTrips} trips)
                                </span>
                                <div className="flex gap-0.5">
                                  <button
                                    onClick={() => handleMoveVendor(slot.slotIndex, idx, 'up')}
                                    disabled={idx === 0}
                                    className="text-xs px-1 py-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                                  >
                                    ▲
                                  </button>
                                  <button
                                    onClick={() => handleMoveVendor(slot.slotIndex, idx, 'down')}
                                    disabled={idx === (vendorPriorities[slot.slotIndex]?.length || 0) - 1}
                                    className="text-xs px-1 py-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                                  >
                                    ▼
                                  </button>
                                  <button
                                    onClick={() => handleToggleVendor(slot.slotIndex, vendorId)}
                                    className="text-xs px-1 py-0.5 rounded hover:bg-red-100 text-red-500"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {/* Add vendor dropdown for unselected vendors */}
                      {vendors.filter((v) => !(vendorPriorities[slot.slotIndex] || []).includes(v.orgId)).length > 0 && (
                        <Select
                          value=""
                          onValueChange={(val) => handleToggleVendor(slot.slotIndex, val)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="+ Add vendor" />
                          </SelectTrigger>
                          <SelectContent>
                            {vendors
                              .filter((v) => !(vendorPriorities[slot.slotIndex] || []).includes(v.orgId))
                              .map((v) => (
                                <SelectItem key={v.orgId} value={v.orgId}>
                                  {v.orgName} ({v.avgDeliveryHours ? `${v.avgDeliveryHours}h` : 'No data'})
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  ))}

                  <div>
                    <Label className="text-sm">Delivery Date</Label>
                    <Input
                      type="date"
                      value={dispatchDate}
                      onChange={(e) => setDispatchDate(e.target.value)}
                      className="w-48 mt-1"
                    />
                  </div>

                  <Button
                    onClick={handleDispatch}
                    disabled={
                      dispatchMutation.isPending ||
                      Object.values(vendorPriorities).some((list) => list.length === 0)
                    }
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {dispatchMutation.isPending ? 'Dispatching...' : 'Confirm & Start Dispatch'}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Dispatch Status View */}
            {showDispatchStatus && dispatchStatus && (
              <Card>
                <CardContent className="pt-4 space-y-4">
                  <h3 className="text-sm font-semibold">Dispatch Status</h3>
                  {dispatchStatus.slots.map((slot) => {
                    const confirmedEntry = slot.entries.find((e) => e.status === 'confirmed');
                    return (
                      <div key={slot.slotIndex} className="border rounded-md p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">
                            Slot {slot.slotIndex + 1}: {slot.vehicleTypeName}
                          </span>
                          {confirmedEntry && (
                            <Badge className="bg-green-100 text-green-800 text-xs">
                              Confirmed
                            </Badge>
                          )}
                        </div>
                        <div className="space-y-1">
                          {slot.entries.map((entry) => (
                            <div
                              key={entry.id}
                              className={`flex items-center justify-between rounded px-2 py-1.5 text-sm ${
                                entry.status === 'active'
                                  ? 'bg-blue-50 border border-blue-200'
                                  : entry.status === 'confirmed'
                                    ? 'bg-green-50 border border-green-200'
                                    : entry.status === 'expired' || entry.status === 'skipped'
                                      ? 'bg-gray-50 line-through text-muted-foreground'
                                      : 'bg-gray-50'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold w-5">{entry.priority}</span>
                                <span>{entry.vendorOrgName}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {entry.status === 'active' && (
                                  <>
                                    <span className="text-xs text-blue-600">
                                      {getTimeRemaining(entry.expiresAt)}
                                    </span>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-6 text-xs px-2"
                                      onClick={() => {
                                        if (savedPlanId) {
                                          escalateMutation.mutate({
                                            planId: savedPlanId,
                                            slotIndex: slot.slotIndex,
                                          });
                                        }
                                      }}
                                      disabled={escalateMutation.isPending}
                                    >
                                      Skip
                                    </Button>
                                  </>
                                )}
                                {entry.status === 'confirmed' && (
                                  <span className="text-xs text-green-600">Confirmed</span>
                                )}
                                {entry.status === 'pending' && (
                                  <span className="text-xs text-muted-foreground">Pending</span>
                                )}
                                {entry.status === 'expired' && (
                                  <span className="text-xs text-muted-foreground">Expired</span>
                                )}
                                {entry.status === 'skipped' && (
                                  <span className="text-xs text-muted-foreground">Skipped</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}
```

**Step 7: Verify the app compiles**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run typecheck
```

**Step 8: Commit**

```bash
git add apps/web/src/pages/perencanaan.tsx
git commit -m "feat: add vendor selection UI and dispatch status view to consignment planning"
```

---

### Task 11: Manual QA testing

**Step 1: Start the application**

First check if apps are already running:

```bash
lsof -i :5173 -i :3000 -i :3001
```

If not running:

```bash
cd /Users/rajusingh/personal/frisianflag && bun run dev
```

**Step 2: Run seed to populate test data**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run db:seed
```

**Step 3: Test the vendor endpoint**

```bash
curl -s http://localhost:3001/api/consignment/vendors \
  -H "Authorization: Bearer <token>" | jq .
```

Expected: 3 transporter orgs (Maersk ~20h, JCL ~16h, ABI null)

**Step 4: Test the full flow in the browser**

1. Login as `admin@ffi.co.id` / `password123`
2. Navigate to Perencanaan > Konsinyasi tab
3. Select some products, plant, distributor, category
4. Click "Calculate Vehicle Recommendations"
5. Select a recommendation
6. Click "Save as Draft"
7. Click "Confirm & Create Delivery Order"
8. Click "Select Vendors & Dispatch"
9. Verify vendor list shows with avg delivery times
10. Reorder vendors per slot using arrow buttons
11. Click "Confirm & Start Dispatch"
12. Verify dispatch status view shows with countdown timers
13. Test "Skip" button for manual escalation

**Step 5: Commit any fixes**

```bash
git add -A && git commit -m "fix: address QA issues"
```
