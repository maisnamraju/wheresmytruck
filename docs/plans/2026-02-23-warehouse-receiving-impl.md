# Warehouse Receiving View Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Extend the delivery-status page so receiver_manager and receiver_assistant roles see incoming deliveries filtered to their managed distributors, and can record receiving conditions (accepted/partial/rejected) per delivery order.

**Architecture:** Add a `distributor_receivers` join table (many-to-many) and a `delivery_receipts` table. Modify the existing `GET /delivery-status` API to filter by receiver org. Add a `POST /delivery-status/:doId/receive` endpoint. Update the frontend to show receiver-specific stats, a "Receive" button per DO, and a receiving dialog.

**Tech Stack:** Drizzle ORM (PostgreSQL), Elysia (Bun), React + TanStack Query + React Hook Form, Shadcn/ui, @wmt/shared constants

---

### Task 1: Add `distributor_receivers` schema

**Files:**
- Create: `packages/db/src/schema/distributor-receivers.ts`
- Modify: `packages/db/src/schema/index.ts`

**Step 1: Create the schema file**

Create `packages/db/src/schema/distributor-receivers.ts`:

```typescript
import { pgTable, uuid, timestamp, index, unique } from 'drizzle-orm/pg-core';
import { distributors } from './distributors';
import { organizations } from './organizations';

export const distributorReceivers = pgTable(
  'distributor_receivers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    distributorId: uuid('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    receiverOrgId: uuid('receiver_org_id')
      .references(() => organizations.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('distributor_receivers_distributor_id_idx').on(table.distributorId),
    index('distributor_receivers_receiver_org_id_idx').on(table.receiverOrgId),
    unique('distributor_receivers_unique').on(table.distributorId, table.receiverOrgId),
  ],
);
```

**Step 2: Export from schema index**

In `packages/db/src/schema/index.ts`, add this line after the `broadcastOrders` export:

```typescript
export { distributorReceivers } from './distributor-receivers';
```

**Step 3: Commit**

```bash
git add packages/db/src/schema/distributor-receivers.ts packages/db/src/schema/index.ts
git commit -m "feat: add distributor_receivers schema"
```

---

### Task 2: Add `delivery_receipts` schema

**Files:**
- Create: `packages/db/src/schema/delivery-receipts.ts`
- Modify: `packages/db/src/schema/index.ts`

**Step 1: Add ReceiptStatus to shared constants**

In `packages/shared/src/constants.ts`, add after the `BroadcastQueueStatus` block (after line 142):

```typescript
export const ReceiptStatus = {
  ACCEPTED: 'accepted',
  PARTIAL: 'partial',
  REJECTED: 'rejected',
} as const;
export type ReceiptStatus = (typeof ReceiptStatus)[keyof typeof ReceiptStatus];
```

**Step 2: Create the schema file**

Create `packages/db/src/schema/delivery-receipts.ts`:

```typescript
import { pgTable, uuid, varchar, text, timestamp, index } from 'drizzle-orm/pg-core';
import { deliveryOrders } from './delivery-orders';
import { trips } from './trips';
import { users } from './users';

export const deliveryReceipts = pgTable(
  'delivery_receipts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),
    tripId: uuid('trip_id')
      .references(() => trips.id)
      .notNull(),
    receivedBy: uuid('received_by')
      .references(() => users.id)
      .notNull(),
    status: varchar('status', { length: 20 }).notNull(), // 'accepted' | 'partial' | 'rejected'
    receivedQuantity: text('received_quantity'),
    damagedQuantity: text('damaged_quantity'),
    missingQuantity: text('missing_quantity'),
    reason: text('reason'),
    photoKeys: text('photo_keys').array(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('delivery_receipts_do_id_idx').on(table.deliveryOrderId),
    index('delivery_receipts_trip_id_idx').on(table.tripId),
    index('delivery_receipts_received_by_idx').on(table.receivedBy),
  ],
);
```

**Step 3: Export from schema index**

In `packages/db/src/schema/index.ts`, add:

```typescript
export { deliveryReceipts } from './delivery-receipts';
```

**Step 4: Commit**

```bash
git add packages/db/src/schema/delivery-receipts.ts packages/db/src/schema/index.ts packages/shared/src/constants.ts
git commit -m "feat: add delivery_receipts schema and ReceiptStatus constant"
```

---

### Task 3: Generate and run migration

**Files:**
- Generated: `packages/db/src/migrations/XXXX_*.sql`

**Step 1: Generate migration**

```bash
cd packages/db && bun run generate
```

Expected: A new migration SQL file created in `packages/db/src/migrations/` with CREATE TABLE for `distributor_receivers` and `delivery_receipts`.

**Step 2: Run migration**

```bash
cd packages/db && bun run migrate
```

Expected: Migration applied successfully.

**Step 3: Commit**

```bash
git add packages/db/src/migrations/
git commit -m "chore: add migration for distributor_receivers and delivery_receipts"
```

---

### Task 4: Seed distributor-receiver mappings

**Files:**
- Modify: `packages/db/src/seed.ts`

**Step 1: Add import**

In the import block at top of `packages/db/src/seed.ts`, add `distributorReceivers` and `deliveryReceipts` to the schema imports.

**Step 2: Add deletion in cleanup section**

Add these lines before `await db.delete(broadcastOrders);` (respecting FK order):

```typescript
await db.delete(deliveryReceipts);
await db.delete(distributorReceivers);
```

**Step 3: Add seed data**

After the distributors are seeded (find the section where distributors are inserted), add:

```typescript
// --- Distributor-Receiver Mappings ---
await db.insert(distributorReceivers).values([
  { distributorId: distJkt.id, receiverOrgId: distJktOrg.id },
  { distributorId: distSby.id, receiverOrgId: distJktOrg.id },
]);
console.log('Distributor-receiver mappings seeded');
```

Note: The exact distributor variable names depend on what's already in the seed. Check the seed file for the distributor variable names and adjust accordingly.

**Step 4: Run seed**

```bash
cd packages/db && bun run seed
```

Expected: Seed completes successfully with "Distributor-receiver mappings seeded" log.

**Step 5: Commit**

```bash
git add packages/db/src/seed.ts
git commit -m "feat: seed distributor-receiver mappings"
```

---

### Task 5: Update `GET /delivery-status` API for receiver filtering

**Files:**
- Modify: `apps/api/src/routes/delivery-statuses.ts`

**Step 1: Add imports**

At top of `apps/api/src/routes/delivery-statuses.ts`, add `distributorReceivers` to the `@wmt/db` import block. Add `RECEIVER_ROLES` to the `@wmt/shared` import. Also import `inArray` and `sql` from `drizzle-orm`.

**Step 2: Add receiver org filtering in GET / handler**

In the `GET /` handler (around line 50-55), after the existing ORG_SCOPED_ROLES block, add receiver-specific filtering. The current code at lines 52-55 scopes org-scoped roles to transporter trips — but receiver roles should instead be scoped to their mapped distributors.

Replace the existing org-scoped block (lines 52-55):

```typescript
// Org-scoped roles are scoped to their org's trips
if (ORG_SCOPED_ROLES.includes(user.role as UserRole) && user.organizationId) {
  conditions.push(eq(trips.transporterOrgId, user.organizationId));
}
```

With this logic that differentiates transporter vs receiver scoping:

```typescript
// Transporter roles: scoped to their org's trips
if (TRANSPORTER_ROLES.includes(user.role as UserRole) && user.organizationId) {
  conditions.push(eq(trips.transporterOrgId, user.organizationId));
}

// Receiver roles: scoped to their mapped distributors
if (RECEIVER_ROLES.includes(user.role as UserRole) && user.organizationId) {
  const mappedDistributors = await db
    .select({ distributorId: distributorReceivers.distributorId })
    .from(distributorReceivers)
    .where(eq(distributorReceivers.receiverOrgId, user.organizationId));

  const distributorIds = mappedDistributors.map(d => d.distributorId);
  if (distributorIds.length > 0) {
    conditions.push(inArray(deliveryOrders.distributorId, distributorIds));
  } else {
    // No mapped distributors — return empty
    return { ...paginatedResponse([], 0, page, limit), stats: { entrance_mdc: 0, stuffing: 0, exit_mdc: 0 } };
  }
}
```

**Step 3: Add receiver-specific stats**

After the existing stats computation (around line 200), add receiver stats when the user is a receiver role. Modify the return to include receiver-specific stats:

```typescript
// Compute receiver-specific stats
const isReceiver = RECEIVER_ROLES.includes(user.role as UserRole);
const receiverStats = isReceiver ? {
  arriving_today: 0,
  pending_receipt: 0,
  completed_today: 0,
} : null;

if (isReceiver) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (const [, rows] of tripMap.entries()) {
    for (const row of rows) {
      const status = row.currentStatus;
      if (status === 'exit_mdc' || status === 'arrival_destination') {
        receiverStats!.arriving_today++;
      }
      if (status === 'arrival_destination' || status === 'unloading_start' || status === 'unloading_finish') {
        receiverStats!.pending_receipt++;
      }
      if (status === 'completed') {
        receiverStats!.completed_today++;
      }
    }
  }
}
```

Add `receiverStats` to the return object alongside `stats`:

```typescript
return {
  ...paginatedResponse(paginatedTrips, total, page, limit),
  stats,
  receiverStats,
};
```

**Step 4: Commit**

```bash
git add apps/api/src/routes/delivery-statuses.ts
git commit -m "feat: filter delivery-status by receiver org's mapped distributors"
```

---

### Task 6: Add `POST /delivery-status/:doId/receive` API endpoint

**Files:**
- Modify: `apps/api/src/routes/delivery-statuses.ts`

**Step 1: Add imports**

Add `deliveryReceipts` to the `@wmt/db` imports at top of the file (if not already added in Task 5).

**Step 2: Add the receive endpoint**

Add this route after the last `.post()` (unloading route, after line 582) and before the closing semicolon:

```typescript
// ────────────────────────────────────────────
// POST /:doId/receive — Record receiving condition
// ────────────────────────────────────────────
.post(
  '/:doId/receive',
  async ({ params, body, user, set }) => {
    // Verify user is receiver role
    if (!RECEIVER_ROLES.includes(user.role as UserRole)) {
      set.status = 403;
      return { error: 'Only receiver roles can record receiving' };
    }

    // Verify the DO exists and belongs to a distributor mapped to user's org
    const doRecord = await db
      .select({
        id: deliveryOrders.id,
        distributorId: deliveryOrders.distributorId,
      })
      .from(deliveryOrders)
      .where(eq(deliveryOrders.id, params.doId))
      .limit(1);

    if (doRecord.length === 0) {
      set.status = 404;
      return { error: 'Delivery order not found' };
    }

    // Check distributor is mapped to receiver org
    const mapping = await db.query.distributorReceivers.findFirst({
      where: and(
        eq(distributorReceivers.distributorId, doRecord[0].distributorId),
        eq(distributorReceivers.receiverOrgId, user.organizationId!),
      ),
    });

    if (!mapping) {
      set.status = 403;
      return { error: 'This delivery order is not assigned to your organization' };
    }

    // Check if receipt already exists
    const existingReceipt = await db.query.deliveryReceipts.findFirst({
      where: and(
        eq(deliveryReceipts.deliveryOrderId, params.doId),
        eq(deliveryReceipts.tripId, body.tripId),
      ),
    });

    if (existingReceipt) {
      set.status = 409;
      return { error: 'Receipt already recorded for this delivery order' };
    }

    // Create receipt
    const [receipt] = await db
      .insert(deliveryReceipts)
      .values({
        deliveryOrderId: params.doId,
        tripId: body.tripId,
        receivedBy: user.id,
        status: body.status,
        receivedQuantity: body.receivedQuantity || null,
        damagedQuantity: body.damagedQuantity || null,
        missingQuantity: body.missingQuantity || null,
        reason: body.reason || null,
        photoKeys: body.photoKeys || null,
      })
      .returning();

    // Also mark the delivery status as completed if it hasn't been yet
    const deliveryStatus = await db.query.deliveryStatuses.findFirst({
      where: and(
        eq(deliveryStatuses.tripId, body.tripId),
        eq(deliveryStatuses.deliveryOrderId, params.doId),
      ),
    });

    if (deliveryStatus && deliveryStatus.currentStatus !== 'completed') {
      // Auto-complete: transition through remaining states to completed
      try {
        const current = deliveryStatus.currentStatus;
        const now = new Date();
        await db
          .update(deliveryStatuses)
          .set({
            currentStatus: 'completed',
            completedAt: now,
            updatedAt: now,
            // Set arrival/unloading timestamps if not yet set
            ...(deliveryStatus.arrivalAt ? {} : { arrivalAt: now, arrivalBy: user.id }),
            ...(deliveryStatus.unloadingStartAt ? {} : { unloadingStartAt: now, unloadingBy: user.id }),
            ...(deliveryStatus.unloadingFinishAt ? {} : { unloadingFinishAt: now }),
          })
          .where(eq(deliveryStatuses.id, deliveryStatus.id));

        // Log the transition
        await db.insert(deliveryStatusLogs).values({
          deliveryStatusId: deliveryStatus.id,
          fromStatus: current,
          toStatus: 'completed',
          changedBy: user.id,
          metadata: { source: 'receiver_receipt', receiptId: receipt.id, receiptStatus: body.status },
        });
      } catch {
        // Non-fatal: receipt is recorded even if status transition fails
      }
    }

    set.status = 201;
    return receipt;
  },
  {
    auth: true,
    params: t.Object({ doId: t.String() }),
    body: t.Object({
      tripId: t.String(),
      status: t.Union([t.Literal('accepted'), t.Literal('partial'), t.Literal('rejected')]),
      receivedQuantity: t.Optional(t.String()),
      damagedQuantity: t.Optional(t.String()),
      missingQuantity: t.Optional(t.String()),
      reason: t.Optional(t.String()),
      photoKeys: t.Optional(t.Array(t.String())),
    }),
  },
)
```

**Step 3: Commit**

```bash
git add apps/api/src/routes/delivery-statuses.ts
git commit -m "feat: add POST /delivery-status/:doId/receive endpoint"
```

---

### Task 7: Add receipt data to GET /delivery-status response

**Files:**
- Modify: `apps/api/src/routes/delivery-statuses.ts`

**Step 1: Join delivery_receipts in the flat query**

In the `GET /` handler, add a left join to `deliveryReceipts` in the main query (around line 100-108). Add these select fields:

```typescript
// Receipt info
receiptId: deliveryReceipts.id,
receiptStatus: deliveryReceipts.status,
```

Add the join after the distributors join:

```typescript
.leftJoin(deliveryReceipts, eq(deliveryStatuses.deliveryOrderId, deliveryReceipts.deliveryOrderId))
```

**Step 2: Include receipt data in the DO objects**

In the trip grouping section (around line 172-177), update the `deliveryOrders` mapping:

```typescript
deliveryOrders: rows.map((r) => ({
  doId: r.doId,
  doNumber: r.doNumber,
  category: r.category,
  distributorName: r.distributorName,
  receiptId: r.receiptId || null,
  receiptStatus: r.receiptStatus || null,
})),
```

**Step 3: Commit**

```bash
git add apps/api/src/routes/delivery-statuses.ts
git commit -m "feat: include receipt data in delivery-status list response"
```

---

### Task 8: Update frontend types and add receiver detection

**Files:**
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Update types**

Update the `DeliveryOrder` interface (lines 33-38) to include receipt fields:

```typescript
interface DeliveryOrder {
  doId: string;
  doNumber: string;
  category: string;
  distributorName: string | null;
  receiptId: string | null;
  receiptStatus: string | null;
}
```

Update the `DeliveryStatusListResponse` interface (lines 60-71) to include receiver stats:

```typescript
interface DeliveryStatusListResponse {
  data: TripStatus[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: {
    entrance_mdc: number;
    stuffing: number;
    exit_mdc: number;
  };
  receiverStats: {
    arriving_today: number;
    pending_receipt: number;
    completed_today: number;
  } | null;
}
```

**Step 2: Add receiver role detection**

In the `DeliveryStatusPage` component (around line 631), add:

```typescript
const { user } = useAuthStore();
const isReceiver = user?.role === 'receiver_manager' || user?.role === 'receiver_assistant';
```

Note: `useAuthStore` is already imported at line 5.

**Step 3: Commit**

```bash
git add apps/web/src/pages/delivery-status.tsx
git commit -m "feat: add receiver types and role detection to delivery-status page"
```

---

### Task 9: Add receiving dialog component

**Files:**
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Add ReceiveFormValues type**

After the `ExitFormValues` interface (after line 148), add:

```typescript
interface ReceiveFormValues {
  status: 'accepted' | 'partial' | 'rejected';
  receivedQuantity: string;
  damagedQuantity: string;
  missingQuantity: string;
  reason: string;
}
```

**Step 2: Add ReceiveDialog component**

After the `SimpleActionDialog` component (after line 625), add the `ReceiveDialog`:

```typescript
// ---------------------------------------------------------------------------
// Receive Delivery Dialog
// ---------------------------------------------------------------------------

function ReceiveDialog({
  open,
  doItem,
  tripId,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  doItem: DeliveryOrder | null;
  tripId: string | null;
  onClose: () => void;
  onSubmit: (doId: string, tripId: string, data: ReceiveFormValues) => void;
  isPending: boolean;
}) {
  const { register, handleSubmit, reset, watch } = useForm<ReceiveFormValues>({
    defaultValues: {
      status: 'accepted',
      receivedQuantity: '',
      damagedQuantity: '',
      missingQuantity: '',
      reason: '',
    },
  });

  const status = watch('status');

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFormSubmit = (data: ReceiveFormValues) => {
    if (!doItem || !tripId) return;
    onSubmit(doItem.doId, tripId, data);
    reset();
  };

  if (!doItem || !tripId) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Receive Delivery - {doItem.doNumber}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          {/* Status selection */}
          <div className="space-y-2">
            <Label>Receiving Status</Label>
            <div className="flex gap-4">
              {(['accepted', 'partial', 'rejected'] as const).map((s) => (
                <label key={s} className="flex items-center gap-1.5 text-sm cursor-pointer">
                  <input type="radio" value={s} {...register('status')} />
                  <span className="capitalize">{s}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Received quantity */}
          <div className="space-y-2">
            <Label>Received Quantity</Label>
            <Input {...register('receivedQuantity')} placeholder="e.g. 80 of 100 cases" />
          </div>

          {/* Damaged/Missing - shown for partial/rejected */}
          {(status === 'partial' || status === 'rejected') && (
            <>
              <div className="space-y-2">
                <Label>Damaged Quantity</Label>
                <Input {...register('damagedQuantity')} placeholder="e.g. 15 cases" />
              </div>
              <div className="space-y-2">
                <Label>Missing Quantity</Label>
                <Input {...register('missingQuantity')} placeholder="e.g. 5 cases" />
              </div>
              <div className="space-y-2">
                <Label>Reason *</Label>
                <textarea
                  {...register('reason', { required: status !== 'accepted' })}
                  className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  placeholder="Describe the issue..."
                />
              </div>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Receipt
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

**Step 3: Commit**

```bash
git add apps/web/src/pages/delivery-status.tsx
git commit -m "feat: add ReceiveDialog component for warehouse receiving"
```

---

### Task 10: Wire up receive mutation and dialog state

**Files:**
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Add dialog state**

In the `DeliveryStatusPage` component, after the existing dialog state (around line 645), add:

```typescript
const [receiveOpen, setReceiveOpen] = useState(false);
const [selectedDO, setSelectedDO] = useState<DeliveryOrder | null>(null);
const [selectedTripIdForReceive, setSelectedTripIdForReceive] = useState<string | null>(null);
```

**Step 2: Add receive mutation**

After the `simpleActionMutation` (around line 726), add:

```typescript
const receiveMutation = useMutation({
  mutationFn: ({
    doId,
    tripId,
    body,
  }: {
    doId: string;
    tripId: string;
    body: ReceiveFormValues;
  }) =>
    api.post(`/delivery-status/${doId}/receive`, {
      tripId,
      status: body.status,
      receivedQuantity: body.receivedQuantity || undefined,
      damagedQuantity: body.damagedQuantity || undefined,
      missingQuantity: body.missingQuantity || undefined,
      reason: body.reason || undefined,
    }),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['delivery-status'] });
    setReceiveOpen(false);
    setSelectedDO(null);
    setSelectedTripIdForReceive(null);
  },
});
```

**Step 3: Add handler**

After `handleSimpleAction` (around line 782), add:

```typescript
const handleReceiveSubmit = (doId: string, tripId: string, formData: ReceiveFormValues) => {
  receiveMutation.mutate({ doId, tripId, body: formData });
};

const handleReceiveClick = (tripId: string, doItem: DeliveryOrder) => {
  setSelectedTripIdForReceive(tripId);
  setSelectedDO(doItem);
  setReceiveOpen(true);
};
```

**Step 4: Commit**

```bash
git add apps/web/src/pages/delivery-status.tsx
git commit -m "feat: wire up receive mutation and dialog state"
```

---

### Task 11: Update TripCard for receiver view

**Files:**
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Update TripCard props**

Update the `TripCard` component (around line 228) to accept receiver props:

```typescript
function TripCard({
  trip,
  onAction,
  isReceiver,
  onReceive,
}: {
  trip: TripStatus;
  onAction: (trip: TripStatus, action: ReturnType<typeof getNextAction>) => void;
  isReceiver?: boolean;
  onReceive?: (tripId: string, doItem: DeliveryOrder) => void;
}) {
```

**Step 2: Add receipt badges and receive button per DO**

Replace the simple DO number display (line 255 `<span>DO: {doNumbers || '-'}</span>`) with a per-DO list that shows receipt status and a receive button when in receiver mode.

In the `CardContent` section, after the `ProgressStepper` and before the action button, add a section for receiver-specific DO list:

```typescript
{/* Delivery Orders list (for receiver: per-DO receipt actions) */}
{isReceiver && (
  <div className="space-y-2">
    {trip.deliveryOrders.map((doItem) => (
      <div key={doItem.doId} className="flex items-center justify-between text-sm border rounded-md p-2">
        <div className="flex items-center gap-2">
          <span className="font-medium">{doItem.doNumber}</span>
          {doItem.receiptStatus && (
            <Badge
              variant="secondary"
              className={
                doItem.receiptStatus === 'accepted'
                  ? 'bg-green-100 text-green-800'
                  : doItem.receiptStatus === 'partial'
                  ? 'bg-yellow-100 text-yellow-800'
                  : 'bg-red-100 text-red-800'
              }
            >
              {doItem.receiptStatus}
            </Badge>
          )}
        </div>
        {!doItem.receiptStatus && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onReceive?.(trip.tripId, doItem)}
          >
            Receive
          </Button>
        )}
      </div>
    ))}
  </div>
)}
```

**Step 3: Hide sender/transporter action buttons for receiver**

Wrap the existing action button (around line 277-281) in a condition:

```typescript
{!isReceiver && nextAction && (
  <Button size="sm" onClick={() => onAction(trip, nextAction)}>
    {nextAction.label}
  </Button>
)}
```

**Step 4: Commit**

```bash
git add apps/web/src/pages/delivery-status.tsx
git commit -m "feat: update TripCard with receiver-specific DO list and receive buttons"
```

---

### Task 12: Update main page to show receiver stats and pass props

**Files:**
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Add receiver stats import**

Import `MapPin` from lucide-react (it's already imported) and `ClipboardCheck, AlertTriangle` for receiver stat icons. Update the import line (around line 19-27):

```typescript
import {
  Truck,
  Package,
  LogOut as ExitIcon,
  MapPin,
  Loader2,
  Check,
  X,
  Eye,
  ClipboardCheck,
  AlertTriangle,
} from 'lucide-react';
```

**Step 2: Update stats section**

In the render JSX, update the stats cards section (around line 811-846) to conditionally show receiver stats:

```typescript
{/* Status step cards */}
{isReceiver ? (
  <div className="grid grid-cols-3 gap-4">
    <Card>
      <CardContent className="pt-4 flex items-center gap-3">
        <div className="rounded-full bg-blue-100 p-2">
          <Truck className="h-5 w-5 text-blue-600" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Arriving</p>
          <p className="text-2xl font-bold">{data?.receiverStats?.arriving_today ?? 0}</p>
        </div>
      </CardContent>
    </Card>
    <Card>
      <CardContent className="pt-4 flex items-center gap-3">
        <div className="rounded-full bg-orange-100 p-2">
          <AlertTriangle className="h-5 w-5 text-orange-600" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Pending Receipt</p>
          <p className="text-2xl font-bold">{data?.receiverStats?.pending_receipt ?? 0}</p>
        </div>
      </CardContent>
    </Card>
    <Card>
      <CardContent className="pt-4 flex items-center gap-3">
        <div className="rounded-full bg-green-100 p-2">
          <ClipboardCheck className="h-5 w-5 text-green-600" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Completed Today</p>
          <p className="text-2xl font-bold">{data?.receiverStats?.completed_today ?? 0}</p>
        </div>
      </CardContent>
    </Card>
  </div>
) : (
  <div className="grid grid-cols-3 gap-4">
    {/* ... existing sender/transporter stats ... */}
  </div>
)}
```

**Step 3: Pass isReceiver and onReceive to TripCard**

Update the TripCard rendering (around line 859-861):

```typescript
trips.map((trip) => (
  <TripCard
    key={trip.tripId}
    trip={trip}
    onAction={handleAction}
    isReceiver={isReceiver}
    onReceive={handleReceiveClick}
  />
))
```

**Step 4: Add ReceiveDialog to the page**

After the `SimpleActionDialog` (around line 940), add:

```typescript
<ReceiveDialog
  open={receiveOpen}
  doItem={selectedDO}
  tripId={selectedTripIdForReceive}
  onClose={() => {
    setReceiveOpen(false);
    setSelectedDO(null);
    setSelectedTripIdForReceive(null);
  }}
  onSubmit={handleReceiveSubmit}
  isPending={receiveMutation.isPending}
/>
```

**Step 5: Commit**

```bash
git add apps/web/src/pages/delivery-status.tsx
git commit -m "feat: add receiver stats and integrate receive dialog on delivery-status page"
```

---

### Task 13: Add full detail to trip cards for receiver view

**Files:**
- Modify: `apps/api/src/routes/delivery-statuses.ts`
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Enhance GET / response with more detail for each DO**

In the `GET /` handler, add more fields to the select and the DO mapping. Update the select to include:

```typescript
volumeCbm: deliveryOrders.volumeCbm,
weightKg: deliveryOrders.weightKg,
pieceCount: deliveryOrders.pieceCount,
plantName: plants.name,
plantCode: plants.code,
```

Add a join to `plants`:

```typescript
.leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
```

Note: `plants` needs to be imported from `@wmt/db` if not already.

Update the DO mapping to include:

```typescript
deliveryOrders: rows.map((r) => ({
  doId: r.doId,
  doNumber: r.doNumber,
  category: r.category,
  distributorName: r.distributorName,
  receiptId: r.receiptId || null,
  receiptStatus: r.receiptStatus || null,
  volumeCbm: r.volumeCbm ? Number(r.volumeCbm) : null,
  weightKg: r.weightKg ? Number(r.weightKg) : null,
  pieceCount: r.pieceCount || null,
  plantName: r.plantName || null,
})),
```

**Step 2: Update frontend types**

Update the `DeliveryOrder` interface:

```typescript
interface DeliveryOrder {
  doId: string;
  doNumber: string;
  category: string;
  distributorName: string | null;
  receiptId: string | null;
  receiptStatus: string | null;
  volumeCbm: number | null;
  weightKg: number | null;
  pieceCount: number | null;
  plantName: string | null;
}
```

**Step 3: Show full detail in receiver TripCard DO list**

In the receiver DO list section of TripCard, enhance the display:

```typescript
{isReceiver && (
  <div className="space-y-2">
    {trip.deliveryOrders.map((doItem) => (
      <div key={doItem.doId} className="border rounded-md p-3 space-y-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm">{doItem.doNumber}</span>
            <Badge variant="outline" className="text-xs">{doItem.category?.replace('_', ' ')}</Badge>
            {doItem.receiptStatus && (
              <Badge
                variant="secondary"
                className={
                  doItem.receiptStatus === 'accepted'
                    ? 'bg-green-100 text-green-800'
                    : doItem.receiptStatus === 'partial'
                    ? 'bg-yellow-100 text-yellow-800'
                    : 'bg-red-100 text-red-800'
                }
              >
                {doItem.receiptStatus}
              </Badge>
            )}
          </div>
          {!doItem.receiptStatus && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onReceive?.(trip.tripId, doItem)}
            >
              Receive
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
          {doItem.plantName && <span>Plant: {doItem.plantName}</span>}
          {doItem.distributorName && <span>Dist: {doItem.distributorName}</span>}
          {doItem.volumeCbm != null && <span>{doItem.volumeCbm} CBM</span>}
          {doItem.weightKg != null && <span>{doItem.weightKg} KG</span>}
          {doItem.pieceCount != null && <span>{doItem.pieceCount} pcs</span>}
        </div>
      </div>
    ))}
  </div>
)}
```

**Step 4: Commit**

```bash
git add apps/api/src/routes/delivery-statuses.ts apps/web/src/pages/delivery-status.tsx
git commit -m "feat: add full detail view (plant, volume, weight) to receiver trip cards"
```

---

### Task 14: Verify and test end-to-end

**Step 1: Check if app is running**

```bash
lsof -i :5173 && lsof -i :3000
```

If not running, start the app.

**Step 2: Re-seed and verify**

```bash
cd packages/db && bun run seed
```

**Step 3: Test login as receiver_manager**

Login with `warehouse@distjkt.co.id` / `password123`. Navigate to `/delivery-status`. Verify:
- Only see deliveries going to mapped distributors
- Receiver stat cards show (Arriving, Pending Receipt, Completed Today)
- Each DO in trip cards shows full detail (DO number, category, plant, volume, weight, pieces)
- "Receive" button appears on DOs at `arrival_destination` or later
- Clicking "Receive" opens the dialog
- Can submit accepted/partial/rejected receipt
- Receipt badge appears after submission

**Step 4: Final commit**

```bash
git add -A
git commit -m "feat: complete warehouse receiving view for receiver roles"
```
