# Fix Delivery Status Page Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix the delivery-status page by aligning the backend GET endpoint to return trip-grouped data with stats and category filtering, and fix frontend mutation bodies to match the backend API contract.

**Architecture:** Modify the existing GET `/api/delivery-status` endpoint to query flat rows, then group them by tripId in JS. Add `category` query param filtering via `deliveryOrders.category`. Fix 5 frontend mutation calls to send correct field names per the Phase 3 spec.

**Tech Stack:** Elysia (backend), Drizzle ORM, React + TanStack Query (frontend), TypeScript

---

### Task 1: Rewrite backend GET `/api/delivery-status` to return trip-grouped data

**Files:**
- Modify: `apps/api/src/routes/delivery-statuses.ts` (lines 32-121 — the GET `/` handler)

**Step 1: Rewrite the GET `/` handler**

Replace the existing GET `/` handler (lines 32-121) with a new implementation that:

1. Accepts `category` in the query schema alongside existing `page`, `limit`, `status`, `tripId`
2. Queries `deliveryStatuses` joined to `trips`, `deliveryOrders`, `distributors` — same joins as current code
3. Adds a condition: if `query.category` is provided, filter `eq(deliveryOrders.category, query.category)`
4. Groups the flat rows by `tripId` in JS to build `TripStatus[]`
5. Computes `stats` by counting distinct tripIds in each status bucket:
   - `entrance_mdc`: trips where any DO has `currentStatus === 'entrance_mdc'`
   - `stuffing`: trips where any DO has `currentStatus` in `['stuffing_start', 'stuffing_finish']`
   - `exit_mdc`: trips where any DO has `currentStatus === 'exit_mdc'`
6. Returns `{ data, total, page, limit, totalPages, stats }`

The grouping logic for each trip:
- `tripId`, `tripCode` — from the trip join
- `category` — from the first DO's category
- `currentStatus` — the "earliest" status among the trip's DOs (use STATUS_ORDER index comparison)
- `vehiclePlate` — from `deliveryStatuses.vehiclePlateVerified` (first non-null in group)
- `driverPhone` — from `deliveryStatuses.driverPhone` (first non-null)
- `distributorName` — from `distributors.name` (first non-null)
- `deliveryOrders` — array of `{ doId, doNumber, category, distributorName }` for each DO in the trip
- `documents` — `{ ktp, sim, stnk, kir }` from first DO's `hasKtp/hasSim/hasStnk/hasKir` (null if all null)
- `truckPhotoKey` — first non-null in group
- `volume` — from `deliveryStatuses.exitVolume` (first non-null, cast to number)
- `createdAt` — earliest `createdAt` in group

Pagination: apply to the grouped trips (not flat rows). Query all matching flat rows, group them, then slice for the page.

```typescript
// Query schema change — add category
query: t.Object({
  page: t.Optional(t.String()),
  limit: t.Optional(t.String()),
  status: t.Optional(t.String()),
  tripId: t.Optional(t.String()),
  category: t.Optional(t.String()),
}),
```

Status ordering for "earliest" calculation:
```typescript
const STATUS_ORDER = [
  'planned', 'entrance_mdc', 'stuffing_start', 'stuffing_finish',
  'exit_mdc', 'arrival_destination', 'unloading_start', 'unloading_finish', 'completed',
];
```

**Step 2: Verify the API starts without errors**

Run: `cd /Users/rajusingh/personal/frisianflag && curl -s http://localhost:3001/health`
Expected: `{"status":"ok",...}`

Then test the endpoint:
Run: `curl -s -H "Authorization: Bearer <token>" "http://localhost:3001/api/delivery-status?category=GT_LAND&page=1&limit=20"`
Expected: JSON with `data`, `stats`, `total`, `page`, `limit`, `totalPages` fields

**Step 3: Commit**

```bash
git add apps/api/src/routes/delivery-statuses.ts
git commit -m "fix: add trip-grouped response with category filter to GET /delivery-status"
```

---

### Task 2: Fix frontend EntranceFormValues and entranceMutation

**Files:**
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Fix the EntranceFormValues interface and entranceMutation**

The `EntranceFormValues` interface (line 127) currently uses `vehiclePlate` and wraps docs in a nested object. Fix it:

```typescript
// Change interface (line 127-136)
interface EntranceFormValues {
  selectedDOs: string[];
  vehiclePlateVerified: string;  // was: vehiclePlate
  driverPhone: string;
  hasKtp: boolean;               // was: ktp
  hasSim: boolean;               // was: sim
  hasStnk: boolean;              // was: stnk
  hasKir: boolean;               // was: kir
  truckPhotoKey: string;
}
```

Fix the `entranceMutation` body (lines 654-673):
```typescript
mutationFn: ({ tripId, body }: { tripId: string; body: EntranceFormValues }) =>
  api.post(`/delivery-status/${tripId}/entrance`, {
    deliveryOrderIds: body.selectedDOs,
    vehiclePlateVerified: body.vehiclePlateVerified,
    driverPhone: body.driverPhone,
    hasKtp: body.hasKtp,
    hasSim: body.hasSim,
    hasStnk: body.hasStnk,
    hasKir: body.hasKir,
    truckPhotoKey: body.truckPhotoKey || '',
  }),
```

Fix form `register()` calls in the EntranceDialog:
- `register('vehiclePlate')` → `register('vehiclePlateVerified')`
- `register('ktp', ...)` → `register('hasKtp', ...)`
- `register('sim', ...)` → `register('hasSim', ...)`
- `register('stnk', ...)` → `register('hasStnk', ...)`
- `register('kir', ...)` → `register('hasKir', ...)`
- Update the doc checklist array: `(['hasKtp', 'hasSim', 'hasStnk', 'hasKir'] as const)`
- Update defaultValues in useForm to match new field names

**Step 2: Commit**

```bash
git add apps/web/src/pages/delivery-status.tsx
git commit -m "fix: align entrance mutation field names to backend API"
```

---

### Task 3: Fix frontend stuffing, exit, arrival, and unloading mutations

**Files:**
- Modify: `apps/web/src/pages/delivery-status.tsx`

**Step 1: Fix StuffingFormValues and stuffingMutation**

Add `deliveryOrderId` to `StuffingFormValues` (line 139):
```typescript
interface StuffingFormValues {
  deliveryOrderId: string;
  action: 'start' | 'finish';
}
```

Fix stuffingMutation body (line 688):
```typescript
mutationFn: ({ tripId, body }: { tripId: string; body: StuffingFormValues }) =>
  api.post(`/delivery-status/${tripId}/stuffing`, {
    deliveryOrderId: body.deliveryOrderId,
    action: body.action,
  }),
```

Fix StuffingDialog to pass `deliveryOrderId` — use the first DO from the trip:
```typescript
const handleFormSubmit = () => {
  if (!trip) return;
  onSubmit(trip.tripId, {
    deliveryOrderId: trip.deliveryOrders[0]?.doId || '',
    action: stuffingAction,
  });
};
```

**Step 2: Fix ExitFormValues and exitMutation**

Add `deliveryOrderId` and rename `vehiclePlate` to `vehicleNo` in ExitFormValues (line 143):
```typescript
interface ExitFormValues {
  deliveryOrderId: string;
  volume: string;
  vehicleNo: string;     // was: vehiclePlate
  driverPhone: string;
}
```

Fix exitMutation body (line 700):
```typescript
mutationFn: ({ tripId, body }: { tripId: string; body: ExitFormValues }) =>
  api.post(`/delivery-status/${tripId}/exit`, {
    deliveryOrderId: body.deliveryOrderId,
    volume: body.volume ? Number(body.volume) : 0,
    vehicleNo: body.vehicleNo,
    driverPhone: body.driverPhone,
  }),
```

Fix ExitDialog:
- `register('vehiclePlate')` → `register('vehicleNo')`
- Pass `deliveryOrderId` from trip's first DO in handleFormSubmit
- Update defaultValues: `vehiclePlate: ''` → `vehicleNo: ''`

**Step 3: Fix simpleActionMutation (arrival + unloading)**

These endpoints require `{ deliveryOrderId }` in the body. Update the mutation:
```typescript
const simpleActionMutation = useMutation({
  mutationFn: ({ tripId, endpoint, deliveryOrderId }: {
    tripId: string;
    endpoint: string;
    deliveryOrderId: string;
  }) => api.post(`/delivery-status/${tripId}/${endpoint}`, {
    deliveryOrderId,
    ...(endpoint === 'unloading' ? { action: simpleActionEndpoint === 'unloading' ? 'start' : 'finish' } : {}),
  }),
  ...
});
```

Wait — looking more carefully at the backend, arrival expects `{ deliveryOrderId }` and unloading expects `{ deliveryOrderId, action }`. The simpleActionMutation currently handles both arrival and unloading. We need to differentiate:

For arrival (`/arrival`): body = `{ deliveryOrderId }`
For unloading (`/unloading`): body = `{ deliveryOrderId, action: 'start' | 'finish' }`

Update `handleSimpleAction`:
```typescript
const handleSimpleAction = (tripId: string) => {
  const doId = selectedTrip?.deliveryOrders[0]?.doId || '';
  if (simpleActionEndpoint === 'arrival') {
    simpleActionMutation.mutate({ tripId, endpoint: 'arrival', body: { deliveryOrderId: doId } });
  } else {
    // unloading — derive action from current status
    const action = selectedTrip?.currentStatus === 'arrival_destination' ? 'start' : 'finish';
    simpleActionMutation.mutate({ tripId, endpoint: 'unloading', body: { deliveryOrderId: doId, action } });
  }
};
```

Update simpleActionMutation to accept a generic body:
```typescript
const simpleActionMutation = useMutation({
  mutationFn: ({ tripId, endpoint, body }: {
    tripId: string;
    endpoint: string;
    body: Record<string, unknown>;
  }) => api.post(`/delivery-status/${tripId}/${endpoint}`, body),
  ...
});
```

**Step 4: Commit**

```bash
git add apps/web/src/pages/delivery-status.tsx
git commit -m "fix: align stuffing/exit/arrival/unloading mutations to backend API"
```

---

### Task 4: Verify the full page works end-to-end

**Step 1: Open http://localhost:5173/delivery-status in browser**

Expected: Page loads without errors, shows category tabs, stats cards, and trip cards (or empty state if no data for that category).

**Step 2: Check browser console for errors**

Expected: No React errors, no failed API calls.

**Step 3: Final commit if any cleanup needed**

```bash
git add -A
git commit -m "fix: delivery-status page Phase 3 alignment cleanup"
```
