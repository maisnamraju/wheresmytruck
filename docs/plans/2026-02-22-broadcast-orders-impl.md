# Broadcast Orders Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable consignment plans to be broadcast as per-vehicle orders that vendors compete to claim, with 2-hour auto-rebroadcast and 1-hour details deadline.

**Architecture:** New `broadcast_orders` table bridges consignment plans and the existing allocation/confirmation/trip pipeline. A cron job handles expiry and rebroadcast. The frontend adds a broadcast action to the Perencanaan page and a new `/broadcast-orders` page for both planners and vendors.

**Tech Stack:** Drizzle ORM (PostgreSQL), Elysia API, React + TanStack Query + shadcn/ui

---

### Task 1: Add BroadcastOrderStatus constants to shared package

**Files:**
- Modify: `packages/shared/src/constants.ts`

**Step 1: Add the BroadcastOrderStatus constant**

Add after the `ConsignmentPlanStatus` block (after line 114):

```typescript
export const BroadcastOrderStatus = {
  OPEN: 'open',
  CLAIMED: 'claimed',
  CONFIRMED: 'confirmed',
  EXPIRED: 'expired',
} as const;
export type BroadcastOrderStatus = (typeof BroadcastOrderStatus)[keyof typeof BroadcastOrderStatus];
```

**Step 2: Update ConsignmentPlanStatus to include new statuses**

Change the existing `ConsignmentPlanStatus` (lines 109-114) to:

```typescript
export const ConsignmentPlanStatus = {
  DRAFT: 'draft',
  CONFIRMED: 'confirmed',
  ORDERED: 'ordered',
  BROADCASTING: 'broadcasting',
  FULFILLED: 'fulfilled',
} as const;
export type ConsignmentPlanStatus = (typeof ConsignmentPlanStatus)[keyof typeof ConsignmentPlanStatus];
```

**Step 3: Commit**

```bash
git add packages/shared/src/constants.ts
git commit -m "feat: add BroadcastOrderStatus constants and update ConsignmentPlanStatus"
```

---

### Task 2: Add Zod validation schemas for broadcast orders

**Files:**
- Create: `packages/shared/src/schemas/broadcast-order.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/shared/src/types/index.ts`

**Step 1: Create Zod schemas**

Create `packages/shared/src/schemas/broadcast-order.ts`:

```typescript
import { z } from 'zod';

export const broadcastPlanSchema = z.object({
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD format'),
});

export const claimBroadcastOrderSchema = z.object({});

export const confirmBroadcastOrderSchema = z.object({
  vehiclePlate: z.string().min(1, 'Vehicle plate is required'),
  pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD format'),
  pickupTime: z.string().min(1, 'Pickup time is required'),
  etaMdc: z.string().optional(),
  closingDate: z.string().optional(),
  etdVessel: z.string().optional(),
});

export const reassignBroadcastOrderSchema = z.object({
  reason: z.string().optional(),
});
```

**Step 2: Add exports to shared index**

Add to `packages/shared/src/index.ts` in the schemas section:

```typescript
export {
  broadcastPlanSchema,
  claimBroadcastOrderSchema,
  confirmBroadcastOrderSchema,
  reassignBroadcastOrderSchema,
} from './schemas/broadcast-order';
```

**Step 3: Add types to types index**

Add to `packages/shared/src/types/index.ts`:

```typescript
import type {
  broadcastPlanSchema,
  confirmBroadcastOrderSchema,
  reassignBroadcastOrderSchema,
} from '../schemas/broadcast-order.js';

export type BroadcastPlanInput = z.infer<typeof broadcastPlanSchema>;
export type ConfirmBroadcastOrderInput = z.infer<typeof confirmBroadcastOrderSchema>;
export type ReassignBroadcastOrderInput = z.infer<typeof reassignBroadcastOrderSchema>;
```

**Step 4: Commit**

```bash
git add packages/shared/src/schemas/broadcast-order.ts packages/shared/src/index.ts packages/shared/src/types/index.ts
git commit -m "feat: add Zod schemas and types for broadcast orders"
```

---

### Task 3: Create broadcast_orders database schema

**Files:**
- Create: `packages/db/src/schema/broadcast-orders.ts`
- Modify: `packages/db/src/schema/index.ts`

**Step 1: Create the schema file**

Create `packages/db/src/schema/broadcast-orders.ts`:

```typescript
import { pgTable, uuid, varchar, date, timestamp, numeric, integer, index } from 'drizzle-orm/pg-core';
import { consignmentPlans } from './consignment-plans';
import { deliveryOrders } from './delivery-orders';
import { vehicleTypes } from './vehicle-types';
import { plants } from './plants';
import { distributors } from './distributors';
import { organizations } from './organizations';
import { users } from './users';

export const broadcastOrders = pgTable(
  'broadcast_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    broadcastCode: varchar('broadcast_code', { length: 50 }).unique().notNull(),
    consignmentPlanId: uuid('consignment_plan_id')
      .references(() => consignmentPlans.id)
      .notNull(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),
    vehicleTypeId: uuid('vehicle_type_id')
      .references(() => vehicleTypes.id)
      .notNull(),
    vehicleTypeCode: varchar('vehicle_type_code', { length: 20 }).notNull(),
    vehicleTypeName: varchar('vehicle_type_name', { length: 100 }).notNull(),
    plantId: uuid('plant_id')
      .references(() => plants.id)
      .notNull(),
    distributorId: uuid('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    category: varchar('category', { length: 20 }).notNull(),
    weightKg: numeric('weight_kg', { precision: 12, scale: 4 }).notNull(),
    volumeCbm: numeric('volume_cbm', { precision: 12, scale: 6 }).notNull(),
    deliveryDate: date('delivery_date').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('open'),
    claimedByOrgId: uuid('claimed_by_org_id').references(() => organizations.id),
    claimedByUserId: uuid('claimed_by_user_id').references(() => users.id),
    claimedAt: timestamp('claimed_at'),
    detailsDeadline: timestamp('details_deadline'),
    round: integer('round').notNull().default(1),
    expiresAt: timestamp('expires_at').notNull(),
    createdBy: uuid('created_by')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('broadcast_orders_status_idx').on(table.status),
    index('broadcast_orders_consignment_plan_id_idx').on(table.consignmentPlanId),
    index('broadcast_orders_delivery_order_id_idx').on(table.deliveryOrderId),
    index('broadcast_orders_claimed_by_org_id_idx').on(table.claimedByOrgId),
    index('broadcast_orders_expires_at_idx').on(table.expiresAt),
    index('broadcast_orders_delivery_date_idx').on(table.deliveryDate),
  ],
);
```

**Step 2: Export from schema index**

Add to `packages/db/src/schema/index.ts`:

```typescript
export { broadcastOrders } from './broadcast-orders';
```

**Step 3: Generate migration**

Run: `bun run db:generate`

This generates a new SQL migration file in `packages/db/src/migrations/`.

**Step 4: Run migration**

Run: `bun run db:migrate`

**Step 5: Commit**

```bash
git add packages/db/src/schema/broadcast-orders.ts packages/db/src/schema/index.ts packages/db/src/migrations/
git commit -m "feat: add broadcast_orders database schema and migration"
```

---

### Task 4: Create broadcast order API routes — broadcast from plan

**Files:**
- Create: `apps/api/src/routes/broadcast-orders.ts`
- Modify: `apps/api/src/routes/consignment.ts` (add broadcast endpoint)

**Step 1: Add the broadcast endpoint to consignment routes**

Add to `apps/api/src/routes/consignment.ts`, before the closing semicolon of the chain. Import `broadcastOrders` from `@wmt/db` and add this route:

```typescript
  .post(
    '/plans/:id/broadcast',
    async ({ params, body, user, set }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }
      if (plan.status !== 'ordered') {
        set.status = 400;
        return { error: 'Only ordered plans can be broadcast' };
      }

      const optimizationResult = plan.optimizationResult as any;
      if (!optimizationResult?.vehicles?.length) {
        set.status = 400;
        return { error: 'Plan has no vehicle optimization result' };
      }

      // Generate broadcast codes
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const existingCount = await db
        .select({ count: count() })
        .from(broadcastOrders)
        .where(sql`${broadcastOrders.broadcastCode} like ${'BRD-' + today + '%'}`);
      let seq = existingCount[0].count;

      const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // +2 hours

      // Calculate total capacity for weight/volume splitting
      const totalCapacityCbm = optimizationResult.vehicles.reduce(
        (sum: number, v: any) => sum + (v.quantity || 1) * (Number(plan.totalVolumeCbm) / optimizationResult.vehicleCount),
        0,
      );

      const created: any[] = [];
      for (const vehicle of optimizationResult.vehicles) {
        for (let i = 0; i < (vehicle.quantity || 1); i++) {
          seq++;
          const broadcastCode = `BRD-${today}-${String(seq).padStart(3, '0')}`;

          // Split weight/volume proportionally per vehicle
          const shareRatio = 1 / optimizationResult.vehicleCount;
          const slotWeightKg = (Number(plan.totalWeightKg) * shareRatio).toFixed(4);
          const slotVolumeCbm = (Number(plan.totalVolumeCbm) * shareRatio).toFixed(6);

          const [order] = await db
            .insert(broadcastOrders)
            .values({
              broadcastCode,
              consignmentPlanId: plan.id,
              deliveryOrderId: (await db.query.deliveryOrders.findFirst({
                where: sql`${deliveryOrders.doNumber} like ${'DO-CSG-%'} AND ${deliveryOrders.plantId} = ${plan.plantId} AND ${deliveryOrders.distributorId} = ${plan.distributorId}`,
                orderBy: (deliveryOrders, { desc }) => [desc(deliveryOrders.createdAt)],
              }))!.id,
              vehicleTypeId: vehicle.vehicleTypeId,
              vehicleTypeCode: vehicle.vehicleTypeCode,
              vehicleTypeName: vehicle.vehicleTypeName,
              plantId: plan.plantId,
              distributorId: plan.distributorId,
              category: plan.category,
              weightKg: slotWeightKg,
              volumeCbm: slotVolumeCbm,
              deliveryDate: body.deliveryDate,
              status: 'open',
              round: 1,
              expiresAt,
              createdBy: user.id,
            })
            .returning();

          created.push(order);
        }
      }

      // Update plan status
      await db
        .update(consignmentPlans)
        .set({ status: 'broadcasting', updatedAt: new Date() })
        .where(eq(consignmentPlans.id, params.id));

      set.status = 201;
      return { broadcastOrders: created, count: created.length };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        deliveryDate: t.String(),
      }),
    }
  )
```

**Step 2: Commit**

```bash
git add apps/api/src/routes/consignment.ts
git commit -m "feat: add POST /consignment/plans/:id/broadcast endpoint"
```

---

### Task 5: Create broadcast order CRUD API routes

**Files:**
- Create: `apps/api/src/routes/broadcast-orders.ts`

**Step 1: Create the routes file**

Create `apps/api/src/routes/broadcast-orders.ts`:

```typescript
import { Elysia, t } from 'elysia';
import { eq, and, count, or, lt, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  broadcastOrders,
  consignmentPlans,
  plants,
  distributors,
  organizations,
  allocations,
  deliveryOrders,
  confirmations,
  vehicles,
} from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { createOrGroupTrip } from '../services/trip';

export const broadcastOrderRoutes = new Elysia({ prefix: '/broadcast-orders' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const conditions: any[] = [];

      // Vendor planner: see all open + own org's claimed/confirmed
      if (user.role === 'vendor_planner' && user.organizationId) {
        conditions.push(
          or(
            eq(broadcastOrders.status, 'open'),
            eq(broadcastOrders.claimedByOrgId, user.organizationId),
          ),
        );
      }

      if (query.status) {
        conditions.push(eq(broadcastOrders.status, query.status));
      }
      if (query.category) {
        conditions.push(eq(broadcastOrders.category, query.category));
      }
      if (query.deliveryDate) {
        conditions.push(eq(broadcastOrders.deliveryDate, query.deliveryDate));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select({
            id: broadcastOrders.id,
            broadcastCode: broadcastOrders.broadcastCode,
            consignmentPlanId: broadcastOrders.consignmentPlanId,
            vehicleTypeCode: broadcastOrders.vehicleTypeCode,
            vehicleTypeName: broadcastOrders.vehicleTypeName,
            category: broadcastOrders.category,
            weightKg: broadcastOrders.weightKg,
            volumeCbm: broadcastOrders.volumeCbm,
            deliveryDate: broadcastOrders.deliveryDate,
            status: broadcastOrders.status,
            round: broadcastOrders.round,
            expiresAt: broadcastOrders.expiresAt,
            claimedAt: broadcastOrders.claimedAt,
            detailsDeadline: broadcastOrders.detailsDeadline,
            plantName: plants.name,
            plantCode: plants.code,
            distributorName: distributors.name,
            distributorCode: distributors.distributorCode,
            claimedByOrgName: organizations.name,
          })
          .from(broadcastOrders)
          .leftJoin(plants, eq(broadcastOrders.plantId, plants.id))
          .leftJoin(distributors, eq(broadcastOrders.distributorId, distributors.id))
          .leftJoin(organizations, eq(broadcastOrders.claimedByOrgId, organizations.id))
          .where(whereClause)
          .orderBy(getSortOrder(broadcastOrders.createdAt, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(broadcastOrders)
          .where(whereClause),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        status: t.Optional(t.String()),
        category: t.Optional(t.String()),
        deliveryDate: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const result = await db
        .select({
          id: broadcastOrders.id,
          broadcastCode: broadcastOrders.broadcastCode,
          consignmentPlanId: broadcastOrders.consignmentPlanId,
          deliveryOrderId: broadcastOrders.deliveryOrderId,
          vehicleTypeId: broadcastOrders.vehicleTypeId,
          vehicleTypeCode: broadcastOrders.vehicleTypeCode,
          vehicleTypeName: broadcastOrders.vehicleTypeName,
          category: broadcastOrders.category,
          weightKg: broadcastOrders.weightKg,
          volumeCbm: broadcastOrders.volumeCbm,
          deliveryDate: broadcastOrders.deliveryDate,
          status: broadcastOrders.status,
          round: broadcastOrders.round,
          expiresAt: broadcastOrders.expiresAt,
          claimedByOrgId: broadcastOrders.claimedByOrgId,
          claimedAt: broadcastOrders.claimedAt,
          detailsDeadline: broadcastOrders.detailsDeadline,
          createdAt: broadcastOrders.createdAt,
          plantName: plants.name,
          plantCode: plants.code,
          distributorName: distributors.name,
          distributorCode: distributors.distributorCode,
          claimedByOrgName: organizations.name,
        })
        .from(broadcastOrders)
        .leftJoin(plants, eq(broadcastOrders.plantId, plants.id))
        .leftJoin(distributors, eq(broadcastOrders.distributorId, distributors.id))
        .leftJoin(organizations, eq(broadcastOrders.claimedByOrgId, organizations.id))
        .where(eq(broadcastOrders.id, params.id))
        .limit(1);

      if (result.length === 0) {
        set.status = 404;
        return { error: 'Broadcast order not found' };
      }
      return result[0];
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/:id/claim',
    async ({ params, user, set }) => {
      if (!user.organizationId) {
        set.status = 403;
        return { error: 'Only vendor planners with an organization can claim orders' };
      }

      // Atomic claim: only succeeds if status is still 'open'
      const now = new Date();
      const detailsDeadline = new Date(now.getTime() + 60 * 60 * 1000); // +1 hour

      const result = await db
        .update(broadcastOrders)
        .set({
          status: 'claimed',
          claimedByOrgId: user.organizationId,
          claimedByUserId: user.id,
          claimedAt: now,
          detailsDeadline,
          updatedAt: now,
        })
        .where(
          and(
            eq(broadcastOrders.id, params.id),
            eq(broadcastOrders.status, 'open'),
          ),
        )
        .returning();

      if (result.length === 0) {
        // Check if it exists at all
        const existing = await db.query.broadcastOrders.findFirst({
          where: eq(broadcastOrders.id, params.id),
        });
        if (!existing) {
          set.status = 404;
          return { error: 'Broadcast order not found' };
        }
        set.status = 409;
        return { error: 'Order is no longer available (already claimed or expired)' };
      }

      return result[0];
    },
    {
      role: ['vendor_planner'],
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/:id/confirm',
    async ({ params, body, user, set }) => {
      const order = await db.query.broadcastOrders.findFirst({
        where: eq(broadcastOrders.id, params.id),
      });

      if (!order) {
        set.status = 404;
        return { error: 'Broadcast order not found' };
      }
      if (order.status !== 'claimed') {
        set.status = 400;
        return { error: 'Order must be in claimed status to confirm' };
      }
      if (order.claimedByOrgId !== user.organizationId) {
        set.status = 403;
        return { error: 'You can only confirm orders claimed by your organization' };
      }
      if (order.detailsDeadline && new Date() > order.detailsDeadline) {
        set.status = 400;
        return { error: 'Details deadline has passed. Order will be rebroadcast.' };
      }

      // Update broadcast order to confirmed
      const [updated] = await db
        .update(broadcastOrders)
        .set({ status: 'confirmed', updatedAt: new Date() })
        .where(eq(broadcastOrders.id, params.id))
        .returning();

      // Create allocation
      const [allocation] = await db
        .insert(allocations)
        .values({
          deliveryOrderId: order.deliveryOrderId,
          transporterOrgId: order.claimedByOrgId!,
          allocationDate: order.deliveryDate,
          allocationBatch: 'broadcast',
          status: 'confirmed',
        })
        .returning();

      // Resolve vehicleId from plate
      let vehicleId: string | null = null;
      const vehicle = await db.query.vehicles.findFirst({
        where: eq(vehicles.plateNumber, body.vehiclePlate),
      });
      if (vehicle) {
        vehicleId = vehicle.id;
      }

      // Create confirmation
      const [confirmation] = await db
        .insert(confirmations)
        .values({
          allocationId: allocation.id,
          confirmedBy: user.id,
          status: 'confirmed',
          vehicleId,
          vehiclePlate: body.vehiclePlate,
          pickupDate: body.pickupDate,
          pickupTime: body.pickupTime,
          etaMdc: body.etaMdc ? new Date(body.etaMdc) : null,
          closingDate: body.closingDate || null,
          etdVessel: body.etdVessel || null,
        })
        .returning();

      // Create trip
      let trip = null;
      try {
        trip = await createOrGroupTrip({
          transporterOrgId: order.claimedByOrgId!,
          vehiclePlate: body.vehiclePlate,
          deliveryOrderId: order.deliveryOrderId,
        });
      } catch (err: any) {
        console.error('Trip creation failed:', err.message);
      }

      // Check if all broadcast orders for this plan are confirmed → update plan to fulfilled
      const siblings = await db
        .select({ status: broadcastOrders.status })
        .from(broadcastOrders)
        .where(eq(broadcastOrders.consignmentPlanId, order.consignmentPlanId));

      const allConfirmed = siblings.every((s) => s.status === 'confirmed');
      if (allConfirmed) {
        await db
          .update(consignmentPlans)
          .set({ status: 'fulfilled', updatedAt: new Date() })
          .where(eq(consignmentPlans.id, order.consignmentPlanId));
      }

      set.status = 201;
      return { broadcastOrder: updated, allocation, confirmation, trip };
    },
    {
      role: ['vendor_planner'],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        vehiclePlate: t.String(),
        pickupDate: t.String(),
        pickupTime: t.String(),
        etaMdc: t.Optional(t.String()),
        closingDate: t.Optional(t.String()),
        etdVessel: t.Optional(t.String()),
      }),
    }
  )
  .post(
    '/:id/reassign',
    async ({ params, body, set }) => {
      const order = await db.query.broadcastOrders.findFirst({
        where: eq(broadcastOrders.id, params.id),
      });

      if (!order) {
        set.status = 404;
        return { error: 'Broadcast order not found' };
      }
      if (order.status !== 'claimed') {
        set.status = 400;
        return { error: 'Only claimed orders can be reassigned' };
      }

      const now = new Date();
      const [updated] = await db
        .update(broadcastOrders)
        .set({
          status: 'open',
          claimedByOrgId: null,
          claimedByUserId: null,
          claimedAt: null,
          detailsDeadline: null,
          round: order.round + 1,
          expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          updatedAt: now,
        })
        .where(eq(broadcastOrders.id, params.id))
        .returning();

      return updated;
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        reason: t.Optional(t.String()),
      }),
    }
  );
```

**Step 2: Register the routes in the API server**

Find the main API entry point (likely `apps/api/src/index.ts` or similar) and add:

```typescript
import { broadcastOrderRoutes } from './routes/broadcast-orders';
```

And add `.use(broadcastOrderRoutes)` to the Elysia chain.

**Step 3: Commit**

```bash
git add apps/api/src/routes/broadcast-orders.ts apps/api/src/index.ts
git commit -m "feat: add broadcast order CRUD and claim/confirm/reassign API routes"
```

---

### Task 6: Create broadcast order expiry cron job

**Files:**
- Create: `apps/api/src/cron/broadcast-order-expiry.ts`

**Step 1: Create the cron file**

Create `apps/api/src/cron/broadcast-order-expiry.ts`:

```typescript
import { and, eq, lt } from 'drizzle-orm';
import { db } from '@wmt/db';
import { broadcastOrders } from '@wmt/db';

const EXPIRY_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

async function processExpiredBroadcastOrders() {
  try {
    const now = new Date();

    // 1. Expire unclaimed open orders past their expires_at
    const expiredOpen = await db
      .update(broadcastOrders)
      .set({ status: 'expired', updatedAt: now })
      .where(
        and(
          eq(broadcastOrders.status, 'open'),
          lt(broadcastOrders.expiresAt, now),
        ),
      )
      .returning();

    // 2. Expire claimed orders past their details_deadline
    const expiredClaimed = await db
      .update(broadcastOrders)
      .set({ status: 'expired', updatedAt: now })
      .where(
        and(
          eq(broadcastOrders.status, 'claimed'),
          lt(broadcastOrders.detailsDeadline, now),
        ),
      )
      .returning();

    // 3. Rebroadcast all expired orders
    const allExpired = [...expiredOpen, ...expiredClaimed];
    for (const order of allExpired) {
      await db
        .update(broadcastOrders)
        .set({
          status: 'open',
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
      console.log(
        `[Cron] Rebroadcast ${allExpired.length} broadcast orders (${expiredOpen.length} unclaimed, ${expiredClaimed.length} unconfirmed)`,
      );
    }
  } catch (err) {
    console.error('[Cron] Broadcast order expiry error:', err);
  }
}

export function startBroadcastOrderExpiryCron() {
  console.log('[Cron] Broadcast order expiry cron started (every 2 min)');
  setInterval(processExpiredBroadcastOrders, EXPIRY_INTERVAL_MS);
  processExpiredBroadcastOrders();
}
```

**Step 2: Register the cron in the API startup**

In the main API entry file, import and call:

```typescript
import { startBroadcastOrderExpiryCron } from './cron/broadcast-order-expiry';
// ...after server starts:
startBroadcastOrderExpiryCron();
```

**Step 3: Commit**

```bash
git add apps/api/src/cron/broadcast-order-expiry.ts apps/api/src/index.ts
git commit -m "feat: add broadcast order expiry cron with auto-rebroadcast"
```

---

### Task 7: Add broadcast action to Perencanaan page

**Files:**
- Modify: `apps/web/src/pages/perencanaan.tsx`

**Step 1: Add broadcast dialog to the Konsinyasi tab**

In the existing plan detail view (the Sheet component that shows plan details), add a "Broadcast to Vendors" button that appears when the plan status is `ordered`. The button opens a Dialog with:

- A summary of vehicle slots from the optimization result
- A date input for `deliveryDate` defaulting to today
- A confirm button that calls `POST /api/consignment/plans/:id/broadcast`

Add the mutation:

```typescript
const broadcastMutation = useMutation({
  mutationFn: (data: { planId: string; deliveryDate: string }) =>
    api.post(`/consignment/plans/${data.planId}/broadcast`, {
      deliveryDate: data.deliveryDate,
    }),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
  },
});
```

Add a `broadcastDate` state and dialog UI showing:
- Vehicle slot summary from the plan's optimization result
- Date picker input
- "Broadcast" button calling the mutation

The button should only appear when `selectedPlan.status === 'ordered'`.

After broadcast succeeds, show a success message and the plan status badge should change to `broadcasting`.

Also update the plan status badge color mapping to include:
```typescript
broadcasting: 'bg-blue-100 text-blue-800',
fulfilled: 'bg-green-100 text-green-800',
```

**Step 2: Commit**

```bash
git add apps/web/src/pages/perencanaan.tsx
git commit -m "feat: add broadcast to vendors action on Perencanaan page"
```

---

### Task 8: Create broadcast orders page (frontend)

**Files:**
- Create: `apps/web/src/pages/broadcast-orders.tsx`

**Step 1: Create the page component**

Create `apps/web/src/pages/broadcast-orders.tsx` following the same pattern as `allocations.tsx`:

```typescript
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Radio, Search, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
```

The page should contain:

**State:** `page`, `statusFilter`, `deliveryDateFilter`, `claimDialogOpen`, `confirmDialogOpen`, `selectedOrder`, `vehiclePlate`, `pickupDate`, `pickupTime`, `etaMdc`

**Query:**
```typescript
const { data } = useQuery({
  queryKey: ['broadcast-orders', page, statusFilter, deliveryDateFilter],
  queryFn: () => api.get(`/broadcast-orders?page=${page}&limit=20&status=${statusFilter}&deliveryDate=${deliveryDateFilter}`),
  refetchInterval: 30000, // Poll every 30 seconds for live updates
});
```

**Mutations:**
- `claimMutation`: `POST /broadcast-orders/:id/claim`
- `confirmMutation`: `POST /broadcast-orders/:id/confirm` with vehicle details body
- `reassignMutation`: `POST /broadcast-orders/:id/reassign`

**Table columns:** Broadcast Code, Vehicle Type, Route (Plant → Distributor), Delivery Date, Status (badge), Vendor (if claimed), Round, Time Left (countdown), Actions

**Status badges:**
- `open`: blue
- `claimed`: yellow
- `confirmed`: green
- `expired`: gray

**Time Left column:** Calculate `expiresAt - now` for open orders, `detailsDeadline - now` for claimed orders. Show as "Xh Ym" countdown. Show "Expired" if past. Use a `useEffect` with 1-minute interval to refresh the countdown display.

**Actions column (conditional on role):**
- Vendor planner + status `open`: "Claim" button
- Vendor planner + status `claimed` + own org: "Fill Details" button
- FFI admin/planner + status `claimed`: "Reassign" button

**Claim dialog:** Simple confirmation "Are you sure you want to claim this order? You will have 1 hour to fill in vehicle details."

**Confirm (Fill Details) dialog:** Form with fields:
- Vehicle Plate (text input, required)
- Pickup Date (date input, required)
- Pickup Time (time input, required)
- ETA at MDC (datetime-local input, optional)
- Closing Date (date input, optional, for sea freight)
- ETD Vessel (date input, optional, for sea freight)

**Step 2: Commit**

```bash
git add apps/web/src/pages/broadcast-orders.tsx
git commit -m "feat: add broadcast orders page with claim/confirm/reassign UI"
```

---

### Task 9: Add route and navigation for broadcast orders page

**Files:**
- Modify: `apps/web/src/router.tsx`
- Modify: `apps/web/src/layouts/app-layout.tsx`

**Step 1: Add route to router.tsx**

Add import at the top:

```typescript
import { BroadcastOrdersPage } from '@/pages/broadcast-orders';
```

Add route definition after `perencanaanRoute`:

```typescript
const broadcastOrdersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/broadcast-orders',
  component: BroadcastOrdersPage,
});
```

Add `broadcastOrdersRoute` to the `authenticatedRoute.addChildren([...])` array.

**Step 2: Add nav item to app-layout.tsx**

Import `Radio` icon from lucide-react (for broadcast).

Add to the `navigation` array, in the "Pesanan" children after "Confirmation":

```typescript
{ label: 'Broadcast Orders', href: '/broadcast-orders', icon: Radio },
```

**Step 3: Commit**

```bash
git add apps/web/src/router.tsx apps/web/src/layouts/app-layout.tsx
git commit -m "feat: add broadcast orders route and navigation entry"
```

---

### Task 10: Add API tests for broadcast order endpoints

**Files:**
- Modify: `apps/api/src/__tests__/api.test.ts`

**Step 1: Add broadcast order test section**

Add a new `describe('Broadcast Orders', ...)` block at the end of the test file. Use the planner token to:

1. Create a consignment plan (via existing flow)
2. Confirm the plan (creates DO)
3. Broadcast the plan: `POST /api/consignment/plans/:id/broadcast` with `deliveryDate`
4. Verify broadcast orders are created with status `open`
5. List broadcast orders: `GET /api/broadcast-orders`
6. Claim an order using vendor planner token: `POST /api/broadcast-orders/:id/claim`
7. Verify status changed to `claimed`
8. Confirm with vehicle details: `POST /api/broadcast-orders/:id/confirm`
9. Verify allocation, confirmation, and trip were created
10. Test reassign flow: create another broadcast, claim it, then reassign with admin token
11. Test 409 on double-claim

Use the existing test patterns: `fetch()` with `authHeaders()`, `expect(res.status).toBe(...)`.

**Step 2: Run tests**

Run: `bun run test:api`

Expected: All tests pass.

**Step 3: Commit**

```bash
git add apps/api/src/__tests__/api.test.ts
git commit -m "test: add broadcast order API endpoint tests"
```

---

### Task 11: Verify end-to-end flow

**Step 1: Ensure services are running**

Check if the app is already running on ports 5173 and 3000. If not, start:

```bash
docker compose up -d   # PostgreSQL, Redis, Garage
bun run db:migrate     # Run latest migration
bun run dev            # Start API + Web
```

**Step 2: Manual verification checklist**

1. Login as `planner@ffi.co.id`
2. Navigate to Perencanaan → Konsinyasi tab
3. Create a consignment plan with products, confirm it
4. Click "Broadcast to Vendors" → set delivery date → confirm
5. Navigate to Broadcast Orders page → verify orders appear as `open`
6. Login as a vendor planner
7. See open orders → click "Claim" on one
8. Click "Fill Details" → enter vehicle plate, pickup date/time → confirm
9. Verify the order moves to `confirmed`
10. Check Allocations page → allocation exists
11. Check Confirmations page → confirmation exists

**Step 3: Final commit with any fixes**

```bash
git add -A
git commit -m "feat: broadcast orders end-to-end complete"
```
