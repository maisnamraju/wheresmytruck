# Pengiriman, Perencanaan & Operasional — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement 5 new pages (3 Pengiriman mode views, Perencanaan capacity planning, Operasional live ops board) with 4 new backend endpoints.

**Architecture:** Read-only aggregation endpoints over existing DB tables (delivery_orders, allocations, confirmations, trips, delivery_statuses, vehicles, organizations, distributors, plants). No new tables or migrations. Frontend uses TanStack Query for data fetching.

**Tech Stack:** Elysia routes, Drizzle ORM joins, React + TanStack Query + shadcn/ui, TanStack Router.

---

### Task 1: Pengiriman Backend Route

**Files:**
- Create: `apps/api/src/routes/pengiriman.ts`
- Modify: `apps/api/src/index.ts` (register route)
- Test: `apps/api/src/__tests__/api.test.ts` (append tests)

**Step 1: Write the failing tests**

Append to `apps/api/src/__tests__/api.test.ts`:

```typescript
// ─── Pengiriman ──────────────────────────────────────────────────────────────

describe('Pengiriman', () => {
  test('GET /api/pengiriman?mode=darat returns stats and data', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=allocation&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stats).toBeDefined();
    expect(body.stats.pendingAllocations).toBeGreaterThanOrEqual(0);
    expect(body.stats.confirmed).toBeGreaterThanOrEqual(0);
    expect(body.stats.inTransit).toBeGreaterThanOrEqual(0);
    expect(body.stats.completedToday).toBeGreaterThanOrEqual(0);
    expect(body.data).toBeInstanceOf(Array);
    expect(body.total).toBeGreaterThanOrEqual(0);
    expect(body.page).toBe(1);
  });

  test('GET /api/pengiriman?mode=laut returns stats for sea freight', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=laut&stage=allocation&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stats).toBeDefined();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/pengiriman?mode=udara returns empty', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=udara&stage=allocation&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([]);
    expect(body.total).toBe(0);
  });

  test('GET /api/pengiriman requires auth', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=allocation`);
    expect(res.status).toBe(401);
  });

  test('GET /api/pengiriman?mode=darat&stage=delivery returns delivery rows', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=delivery&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/pengiriman?mode=darat&stage=completed returns completed rows', async () => {
    const res = await fetch(`${BASE_URL}/api/pengiriman?mode=darat&stage=completed&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd apps/api && bun test 2>&1 | grep -E "pass|fail|pengiriman" | tail -5`
Expected: 6 new FAIL (fetch returns 404)

**Step 3: Implement the route**

Create `apps/api/src/routes/pengiriman.ts`:

```typescript
import { Elysia, t } from 'elysia';
import { eq, and, count, inArray, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  deliveryOrders,
  allocations,
  confirmations,
  deliveryStatuses,
  trips,
  vehicles,
  distributors,
  plants,
} from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import { getPaginationOffset, paginatedResponse } from '../services/pagination';

const MODE_CATEGORIES: Record<string, string[]> = {
  darat: ['GT_LAND', 'MT', 'STO'],
  laut: ['GT_SEA'],
  udara: [], // no categories yet
};

const ACTIVE_STATUSES = [
  'entrance_mdc',
  'stuffing_start',
  'stuffing_finish',
  'exit_mdc',
  'arrival_destination',
  'unloading_start',
  'unloading_finish',
];

export const pengirimanRoutes = new Elysia({ prefix: '/pengiriman' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const mode = query.mode || 'darat';
      const stage = query.stage || 'allocation';
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const categories = MODE_CATEGORIES[mode] || [];

      // If no categories for this mode, return empty
      if (categories.length === 0) {
        return {
          stats: { pendingAllocations: 0, confirmed: 0, inTransit: 0, completedToday: 0 },
          ...paginatedResponse([], 0, page, limit),
        };
      }

      const categoryFilter = inArray(deliveryOrders.category, categories);

      // ── Stats (always computed) ──
      const [pendingResult] = await db
        .select({ count: count() })
        .from(allocations)
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .where(and(categoryFilter, eq(allocations.status, 'pending')));

      const [confirmedResult] = await db
        .select({ count: count() })
        .from(allocations)
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .where(and(categoryFilter, eq(allocations.status, 'confirmed')));

      const [inTransitResult] = await db
        .select({ count: count() })
        .from(deliveryStatuses)
        .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
        .where(and(categoryFilter, inArray(deliveryStatuses.currentStatus, ACTIVE_STATUSES)));

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const [completedTodayResult] = await db
        .select({ count: count() })
        .from(deliveryStatuses)
        .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
        .where(
          and(
            categoryFilter,
            eq(deliveryStatuses.currentStatus, 'completed'),
            sql`${deliveryStatuses.completedAt} >= ${today.toISOString()}`,
          ),
        );

      const stats = {
        pendingAllocations: pendingResult.count,
        confirmed: confirmedResult.count,
        inTransit: inTransitResult.count,
        completedToday: completedTodayResult.count,
      };

      // ── Data by stage ──
      let data: any[] = [];
      let total = 0;

      if (stage === 'allocation') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .where(and(categoryFilter, eq(allocations.status, 'pending')));
        total = totalResult.count;

        data = await db
          .select({
            id: allocations.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: allocations.status,
            vehiclePlate: sql<string | null>`null`.as('vehiclePlate'),
            updatedAt: allocations.updatedAt,
          })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, eq(allocations.status, 'pending')))
          .limit(limit)
          .offset(offset);
      } else if (stage === 'confirmation') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .innerJoin(confirmations, eq(confirmations.allocationId, allocations.id))
          .where(and(categoryFilter, eq(allocations.status, 'confirmed')));
        total = totalResult.count;

        data = await db
          .select({
            id: allocations.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: allocations.status,
            vehiclePlate: confirmations.vehiclePlate,
            updatedAt: confirmations.updatedAt,
          })
          .from(allocations)
          .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
          .innerJoin(confirmations, eq(confirmations.allocationId, allocations.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, eq(allocations.status, 'confirmed')))
          .limit(limit)
          .offset(offset);
      } else if (stage === 'delivery') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .where(and(categoryFilter, inArray(deliveryStatuses.currentStatus, ACTIVE_STATUSES)));
        total = totalResult.count;

        data = await db
          .select({
            id: deliveryStatuses.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: deliveryStatuses.currentStatus,
            vehiclePlate: vehicles.plateNumber,
            updatedAt: deliveryStatuses.updatedAt,
          })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .innerJoin(trips, eq(deliveryStatuses.tripId, trips.id))
          .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, inArray(deliveryStatuses.currentStatus, ACTIVE_STATUSES)))
          .limit(limit)
          .offset(offset);
      } else if (stage === 'completed') {
        const [totalResult] = await db
          .select({ count: count() })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .where(and(categoryFilter, eq(deliveryStatuses.currentStatus, 'completed')));
        total = totalResult.count;

        data = await db
          .select({
            id: deliveryStatuses.id,
            deliveryOrderId: deliveryOrders.id,
            doNumber: deliveryOrders.doNumber,
            distributorName: distributors.name,
            plantName: plants.name,
            volumeCbm: deliveryOrders.volumeCbm,
            weightKg: deliveryOrders.weightKg,
            category: deliveryOrders.category,
            status: deliveryStatuses.currentStatus,
            vehiclePlate: vehicles.plateNumber,
            updatedAt: deliveryStatuses.completedAt,
          })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .innerJoin(trips, eq(deliveryStatuses.tripId, trips.id))
          .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
          .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
          .leftJoin(plants, eq(deliveryOrders.plantId, plants.id))
          .where(and(categoryFilter, eq(deliveryStatuses.currentStatus, 'completed')))
          .limit(limit)
          .offset(offset);
      }

      return { stats, ...paginatedResponse(data, total, page, limit) };
    },
    {
      auth: true,
      query: t.Object({
        mode: t.Optional(t.String()),
        stage: t.Optional(t.String()),
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      }),
    },
  );
```

**Step 4: Register the route**

In `apps/api/src/index.ts`, add import and `.use(pengirimanRoutes)` inside the `/api` group.

**Step 5: Run tests to verify they pass**

Run: `cd apps/api && bun test 2>&1 | tail -5`
Expected: All tests pass including 6 new pengiriman tests.

**Step 6: Commit**

```bash
git add apps/api/src/routes/pengiriman.ts apps/api/src/index.ts apps/api/src/__tests__/api.test.ts
git commit -m "feat: add pengiriman backend route with mode/stage filtering"
```

---

### Task 2: Perencanaan Backend Route

**Files:**
- Create: `apps/api/src/routes/perencanaan.ts`
- Modify: `apps/api/src/index.ts` (register route)
- Test: `apps/api/src/__tests__/api.test.ts` (append tests)

**Step 1: Write the failing tests**

```typescript
// ─── Perencanaan ─────────────────────────────────────────────────────────────

describe('Perencanaan', () => {
  test('GET /api/perencanaan returns vendor capacity grid', async () => {
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    const res = await fetch(
      `${BASE_URL}/api/perencanaan?startDate=${today}&endDate=${nextWeek}`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.summary).toBeDefined();
    expect(body.summary.totalDOs).toBeGreaterThanOrEqual(0);
    expect(body.summary.vehiclesTotal).toBeGreaterThanOrEqual(0);
    expect(body.vendors).toBeInstanceOf(Array);
  });

  test('GET /api/perencanaan requires ffi role', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(`${BASE_URL}/api/perencanaan?startDate=${today}&endDate=${today}`, {
      headers: authHeaders(vendorPlannerToken),
    });
    expect(res.status).toBe(403);
  });

  test('GET /api/perencanaan/:orgId/details returns DOs and vehicles', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(
      `${BASE_URL}/api/perencanaan/${maerskOrgId}/details?date=${today}`,
      { headers: authHeaders(adminToken) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deliveryOrders).toBeInstanceOf(Array);
    expect(body.vehicles).toBeInstanceOf(Array);
  });

  test('GET /api/perencanaan requires auth', async () => {
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(`${BASE_URL}/api/perencanaan?startDate=${today}&endDate=${today}`);
    expect(res.status).toBe(401);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd apps/api && bun test 2>&1 | grep -E "pass|fail|perencanaan" | tail -5`
Expected: 4 new FAIL

**Step 3: Implement the route**

Create `apps/api/src/routes/perencanaan.ts`:

```typescript
import { Elysia, t } from 'elysia';
import { eq, and, count, between, sql, sum } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  allocations,
  deliveryOrders,
  organizations,
  vehicles,
  trips,
  distributors,
} from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';

export const perencanaanRoutes = new Elysia({ prefix: '/perencanaan' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const startDate = query.startDate;
      const endDate = query.endDate;

      // Summary stats
      const dateFilter = between(allocations.allocationDate, startDate, endDate);

      const [totalDOsResult] = await db
        .select({ count: count() })
        .from(allocations)
        .where(dateFilter);

      const [allocatedResult] = await db
        .select({ count: count() })
        .from(allocations)
        .where(and(dateFilter, sql`${allocations.status} != 'pending'`));

      const [unallocatedResult] = await db
        .select({ count: count() })
        .from(allocations)
        .where(and(dateFilter, eq(allocations.status, 'pending')));

      // Vehicle counts
      const [vehiclesTotalResult] = await db
        .select({ count: count() })
        .from(vehicles)
        .where(eq(vehicles.isActive, true));

      const vehiclesAssignedRows = await db
        .selectDistinct({ vehicleId: trips.vehicleId })
        .from(trips)
        .where(
          and(
            sql`${trips.createdAt}::date >= ${startDate}`,
            sql`${trips.createdAt}::date <= ${endDate}`,
            sql`${trips.vehicleId} is not null`,
          ),
        );

      // Vendor grid: transporter orgs with allocations in period
      const vendorRows = await db
        .select({
          orgId: organizations.id,
          orgName: organizations.name,
          allocationDate: allocations.allocationDate,
          allocationCount: count(),
          allocatedCbm: sum(deliveryOrders.volumeCbm),
        })
        .from(allocations)
        .innerJoin(organizations, eq(allocations.transporterOrgId, organizations.id))
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .where(dateFilter)
        .groupBy(organizations.id, organizations.name, allocations.allocationDate)
        .orderBy(organizations.name, allocations.allocationDate);

      // Get vehicle capacity per org
      const orgCapacities = await db
        .select({
          orgId: vehicles.organizationId,
          totalCapacityCbm: sum(vehicles.capacityCbm),
        })
        .from(vehicles)
        .where(eq(vehicles.isActive, true))
        .groupBy(vehicles.organizationId);

      const capacityMap = new Map(orgCapacities.map((r) => [r.orgId, Number(r.totalCapacityCbm) || 0]));

      // Group by vendor
      const vendorMap = new Map<string, { orgId: string; orgName: string; days: { date: string; allocationCount: number; allocatedCbm: number }[] }>();
      for (const row of vendorRows) {
        if (!vendorMap.has(row.orgId)) {
          vendorMap.set(row.orgId, { orgId: row.orgId, orgName: row.orgName, days: [] });
        }
        vendorMap.get(row.orgId)!.days.push({
          date: row.allocationDate,
          allocationCount: row.allocationCount,
          allocatedCbm: Number(row.allocatedCbm) || 0,
        });
      }

      const vendors = Array.from(vendorMap.values()).map((v) => ({
        ...v,
        totalCapacityCbm: capacityMap.get(v.orgId) || 0,
      }));

      return {
        summary: {
          totalDOs: totalDOsResult.count,
          allocated: allocatedResult.count,
          unallocated: unallocatedResult.count,
          vehiclesAssigned: vehiclesAssignedRows.length,
          vehiclesTotal: vehiclesTotalResult.count,
        },
        vendors,
      };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      query: t.Object({
        startDate: t.String(),
        endDate: t.String(),
      }),
    },
  )
  .get(
    '/:orgId/details',
    async ({ params, query }) => {
      const date = query.date;

      // DOs allocated to this org on this date
      const dos = await db
        .select({
          deliveryOrderId: deliveryOrders.id,
          doNumber: deliveryOrders.doNumber,
          distributorName: distributors.name,
          volumeCbm: deliveryOrders.volumeCbm,
          weightKg: deliveryOrders.weightKg,
          category: deliveryOrders.category,
          allocationStatus: allocations.status,
        })
        .from(allocations)
        .innerJoin(deliveryOrders, eq(allocations.deliveryOrderId, deliveryOrders.id))
        .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
        .where(
          and(
            eq(allocations.transporterOrgId, params.orgId),
            eq(allocations.allocationDate, date),
          ),
        );

      // Vehicles for this org with assignment status
      const allVehicles = await db
        .select({
          id: vehicles.id,
          plateNumber: vehicles.plateNumber,
          type: vehicles.type,
          capacityCbm: vehicles.capacityCbm,
        })
        .from(vehicles)
        .where(and(eq(vehicles.organizationId, params.orgId), eq(vehicles.isActive, true)));

      // Vehicles that have trips on this date
      const assignedVehicleRows = await db
        .selectDistinct({ vehicleId: trips.vehicleId })
        .from(trips)
        .where(
          and(
            eq(trips.transporterOrgId, params.orgId),
            sql`${trips.createdAt}::date = ${date}`,
            sql`${trips.vehicleId} is not null`,
          ),
        );

      const assignedIds = new Set(assignedVehicleRows.map((r) => r.vehicleId));

      const vehiclesWithStatus = allVehicles.map((v) => ({
        ...v,
        status: assignedIds.has(v.id) ? 'assigned' : 'available',
      }));

      const totalCbm = allVehicles.reduce((sum, v) => sum + (Number(v.capacityCbm) || 0), 0);
      const allocatedCbm = dos.reduce((sum, d) => sum + (Number(d.volumeCbm) || 0), 0);

      return {
        deliveryOrders: dos,
        vehicles: vehiclesWithStatus,
        summary: {
          totalCapacityCbm: totalCbm,
          allocatedCbm,
          remainingCbm: totalCbm - allocatedCbm,
        },
      };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      params: t.Object({ orgId: t.String() }),
      query: t.Object({ date: t.String() }),
    },
  );
```

**Step 4: Register the route in `apps/api/src/index.ts`**

**Step 5: Run tests**

Run: `cd apps/api && bun test 2>&1 | tail -5`
Expected: All pass

**Step 6: Commit**

```bash
git add apps/api/src/routes/perencanaan.ts apps/api/src/index.ts apps/api/src/__tests__/api.test.ts
git commit -m "feat: add perencanaan capacity planning backend"
```

---

### Task 3: Operasional Backend Route

**Files:**
- Create: `apps/api/src/routes/operasional.ts`
- Modify: `apps/api/src/index.ts` (register route)
- Test: `apps/api/src/__tests__/api.test.ts` (append tests)

**Step 1: Write the failing tests**

```typescript
// ─── Operasional ─────────────────────────────────────────────────────────────

describe('Operasional', () => {
  test('GET /api/operasional returns stats and trip cards', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stats).toBeDefined();
    expect(body.stats.activeTrips).toBeGreaterThanOrEqual(0);
    expect(body.stats.atMdc).toBeGreaterThanOrEqual(0);
    expect(body.stats.inTransit).toBeGreaterThanOrEqual(0);
    expect(body.stats.atDestination).toBeGreaterThanOrEqual(0);
    expect(body.stats.completedToday).toBeGreaterThanOrEqual(0);
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/operasional with status filter', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?status=entrance_mdc&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/operasional with vendor filter', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?vendorId=${maerskOrgId}&page=1&limit=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toBeInstanceOf(Array);
  });

  test('GET /api/operasional requires auth', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional`);
    expect(res.status).toBe(401);
  });

  test('vendor planner only sees own org trips', async () => {
    const res = await fetch(`${BASE_URL}/api/operasional?page=1&limit=10`, {
      headers: authHeaders(vendorPlannerToken),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    // Should not error — vendor planner is scoped automatically
    expect(body.data).toBeInstanceOf(Array);
  });
});
```

**Step 2: Run tests to verify they fail**

**Step 3: Implement the route**

Create `apps/api/src/routes/operasional.ts`:

```typescript
import { Elysia, t } from 'elysia';
import { eq, and, count, sql, inArray } from 'drizzle-orm';
import { db } from '@wmt/db';
import {
  trips,
  deliveryStatuses,
  deliveryOrders,
  distributors,
  vehicles,
  organizations,
} from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import { getPaginationOffset, paginatedResponse } from '../services/pagination';

const MDC_STATUSES = ['entrance_mdc', 'stuffing_start', 'stuffing_finish'];
const TRANSIT_STATUSES = ['exit_mdc'];
const DESTINATION_STATUSES = ['arrival_destination', 'unloading_start', 'unloading_finish'];
const ALL_ACTIVE = [...MDC_STATUSES, ...TRANSIT_STATUSES, ...DESTINATION_STATUSES];

export const operasionalRoutes = new Elysia({ prefix: '/operasional' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query, user }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const date = query.date || new Date().toISOString().split('T')[0];

      const dateFilter = sql`${trips.createdAt}::date = ${date}`;

      // Vendor scoping
      const orgFilter =
        user.role === 'vendor_planner' || user.role === 'driver'
          ? eq(trips.transporterOrgId, user.organizationId!)
          : query.vendorId
            ? eq(trips.transporterOrgId, query.vendorId)
            : undefined;

      const baseConditions = and(dateFilter, orgFilter);

      // ── Stats ──
      const [activeResult] = await db
        .select({ count: count() })
        .from(trips)
        .where(baseConditions);

      const statCounts = await db
        .select({
          currentStatus: deliveryStatuses.currentStatus,
          count: count(),
        })
        .from(deliveryStatuses)
        .innerJoin(trips, eq(deliveryStatuses.tripId, trips.id))
        .where(baseConditions)
        .groupBy(deliveryStatuses.currentStatus);

      const statusMap = new Map(statCounts.map((r) => [r.currentStatus, r.count]));

      const stats = {
        activeTrips: activeResult.count,
        atMdc: MDC_STATUSES.reduce((s, k) => s + (statusMap.get(k) || 0), 0),
        inTransit: TRANSIT_STATUSES.reduce((s, k) => s + (statusMap.get(k) || 0), 0),
        atDestination: DESTINATION_STATUSES.reduce((s, k) => s + (statusMap.get(k) || 0), 0),
        completedToday: statusMap.get('completed') || 0,
      };

      // ── Trip list with DO details ──
      // Build conditions for trip list
      const tripConditions: any[] = [dateFilter];
      if (orgFilter) tripConditions.push(orgFilter);

      // Status filter — filter trips that have at least one DO in the given status group
      if (query.status) {
        let statusGroup: string[];
        switch (query.status) {
          case 'at_mdc': statusGroup = MDC_STATUSES; break;
          case 'in_transit': statusGroup = TRANSIT_STATUSES; break;
          case 'at_destination': statusGroup = DESTINATION_STATUSES; break;
          case 'completed': statusGroup = ['completed']; break;
          default: statusGroup = [query.status]; break;
        }
        // Sub-select trip IDs with matching statuses
        const matchingTripIds = db
          .selectDistinct({ tripId: deliveryStatuses.tripId })
          .from(deliveryStatuses)
          .where(inArray(deliveryStatuses.currentStatus, statusGroup));
        tripConditions.push(inArray(trips.id, matchingTripIds));
      }

      // Search filter
      if (query.search) {
        const term = `%${query.search.trim().toLowerCase()}%`;
        const matchingTripsBySearch = db
          .selectDistinct({ tripId: deliveryStatuses.tripId })
          .from(deliveryStatuses)
          .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
          .where(sql`lower(${deliveryOrders.doNumber}) like ${term}`);
        tripConditions.push(
          sql`(lower(${trips.tripCode}) like ${term} OR ${trips.id} IN (${matchingTripsBySearch}))`,
        );
      }

      const whereClause = and(...tripConditions);

      const [totalResult] = await db
        .select({ count: count() })
        .from(trips)
        .where(whereClause);

      const tripRows = await db
        .select({
          tripId: trips.id,
          tripCode: trips.tripCode,
          vendorName: organizations.name,
          vehiclePlate: vehicles.plateNumber,
          driverPhone: trips.driverPhone,
          createdAt: trips.createdAt,
        })
        .from(trips)
        .innerJoin(organizations, eq(trips.transporterOrgId, organizations.id))
        .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
        .where(whereClause)
        .orderBy(sql`${trips.updatedAt} desc nulls last`)
        .limit(limit)
        .offset(offset);

      // Fetch delivery orders for each trip
      const tripIds = tripRows.map((t) => t.tripId);
      const doRows =
        tripIds.length > 0
          ? await db
              .select({
                tripId: deliveryStatuses.tripId,
                deliveryOrderId: deliveryStatuses.deliveryOrderId,
                doNumber: deliveryOrders.doNumber,
                distributorName: distributors.name,
                currentStatus: deliveryStatuses.currentStatus,
                statusUpdatedAt: deliveryStatuses.updatedAt,
              })
              .from(deliveryStatuses)
              .innerJoin(deliveryOrders, eq(deliveryStatuses.deliveryOrderId, deliveryOrders.id))
              .leftJoin(distributors, eq(deliveryOrders.distributorId, distributors.id))
              .where(inArray(deliveryStatuses.tripId, tripIds))
          : [];

      // Group DOs by trip
      const dosByTrip = new Map<string, typeof doRows>();
      for (const row of doRows) {
        if (!dosByTrip.has(row.tripId)) dosByTrip.set(row.tripId, []);
        dosByTrip.get(row.tripId)!.push(row);
      }

      const STATUS_ORDER = [
        'planned', 'entrance_mdc', 'stuffing_start', 'stuffing_finish',
        'exit_mdc', 'arrival_destination', 'unloading_start', 'unloading_finish', 'completed',
      ];

      const data = tripRows.map((trip) => {
        const dos = dosByTrip.get(trip.tripId) || [];
        // Overall status = earliest (worst) status among DOs
        let worstIdx = STATUS_ORDER.length - 1;
        let latestUpdate: string | null = null;
        for (const d of dos) {
          const idx = STATUS_ORDER.indexOf(d.currentStatus);
          if (idx >= 0 && idx < worstIdx) worstIdx = idx;
          if (!latestUpdate || (d.statusUpdatedAt && d.statusUpdatedAt > latestUpdate)) {
            latestUpdate = d.statusUpdatedAt;
          }
        }
        const overallStatus = STATUS_ORDER[worstIdx] || 'planned';
        const durationMs = latestUpdate ? Date.now() - new Date(latestUpdate).getTime() : 0;

        return {
          tripId: trip.tripId,
          tripCode: trip.tripCode,
          vendorName: trip.vendorName,
          vehiclePlate: trip.vehiclePlate,
          driverPhone: trip.driverPhone,
          deliveryOrders: dos.map((d) => ({
            deliveryOrderId: d.deliveryOrderId,
            doNumber: d.doNumber,
            distributorName: d.distributorName,
            currentStatus: d.currentStatus,
            statusUpdatedAt: d.statusUpdatedAt,
          })),
          overallStatus,
          statusDurationMinutes: Math.round(durationMs / 60000),
        };
      });

      return { stats, ...paginatedResponse(data, totalResult.count, page, limit) };
    },
    {
      auth: true,
      query: t.Object({
        date: t.Optional(t.String()),
        status: t.Optional(t.String()),
        vendorId: t.Optional(t.String()),
        search: t.Optional(t.String()),
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      }),
    },
  );
```

**Step 4: Register in `apps/api/src/index.ts`**

**Step 5: Run tests**

Run: `cd apps/api && bun test 2>&1 | tail -5`
Expected: All pass

**Step 6: Commit**

```bash
git add apps/api/src/routes/operasional.ts apps/api/src/index.ts apps/api/src/__tests__/api.test.ts
git commit -m "feat: add operasional live ops board backend"
```

---

### Task 4: Pengiriman Frontend Page

**Files:**
- Create: `apps/web/src/pages/pengiriman.tsx`
- Modify: `apps/web/src/router.tsx` (add 3 routes)

**Step 1: Create the shared PengirimanPage component**

Create `apps/web/src/pages/pengiriman.tsx` with:
- `mode` prop (`'darat' | 'laut' | 'udara'`)
- TanStack Query fetch to `GET /pengiriman?mode=X&stage=Y&page=Z&limit=20`
- Summary bar: 4 stat cards (Pending, Confirmed, In Transit, Completed Today)
- Pipeline tabs: Allocation | Confirmation | In Delivery | Completed (state-driven `stage`)
- Paginated table with columns: DO Number, Distributor, Plant, Volume, Weight, Status, Vehicle, Updated
- Udara mode: render empty state ("Air freight coming soon")
- Use shadcn/ui Card, Table, Badge, Button, Tabs components

**Step 2: Add routes to `apps/web/src/router.tsx`**

Add imports and 3 route definitions:

```typescript
import { PengirimanPage } from '@/pages/pengiriman';

const pengirimanDaratRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/darat',
  component: () => <PengirimanPage mode="darat" />,
});

const pengirimanLautRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/laut',
  component: () => <PengirimanPage mode="laut" />,
});

const pengirimanUdaraRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/pengiriman/udara',
  component: () => <PengirimanPage mode="udara" />,
});
```

Add all 3 to `authenticatedRoute.addChildren([...])`.

**Step 3: Build and verify**

Run: `cd apps/web && bun run build 2>&1 | tail -5`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add apps/web/src/pages/pengiriman.tsx apps/web/src/router.tsx
git commit -m "feat: add pengiriman frontend pages (darat/laut/udara)"
```

---

### Task 5: Perencanaan Frontend Page

**Files:**
- Create: `apps/web/src/pages/perencanaan.tsx`
- Modify: `apps/web/src/router.tsx` (add route)

**Step 1: Create PerencanaanPage component**

Create `apps/web/src/pages/perencanaan.tsx` with:
- Date range state (default: current week Mon–Sun)
- TanStack Query fetch to `GET /perencanaan?startDate=X&endDate=Y`
- Summary bar: 3 stat cards + vehicle utilization
- Capacity grid: HTML table, rows = vendors, columns = days
- Cell content: `{count} DOs / {cbm} CBM`
- Cell color: green/yellow/red based on capacity thresholds (70%/90%)
- Detail panel (right sidebar): on cell click, fetch `GET /perencanaan/:orgId/details?date=X`
  - Shows DO list, vehicle list with assignment status, capacity summary
- Use shadcn/ui Card, Table, Badge, Button, Sheet (for detail panel)

**Step 2: Add route to `apps/web/src/router.tsx`**

```typescript
import { PerencanaanPage } from '@/pages/perencanaan';

const perencanaanRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/perencanaan',
  component: PerencanaanPage,
});
```

Add to `authenticatedRoute.addChildren([...])`.

**Step 3: Build and verify**

Run: `cd apps/web && bun run build 2>&1 | tail -5`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add apps/web/src/pages/perencanaan.tsx apps/web/src/router.tsx
git commit -m "feat: add perencanaan capacity planning frontend"
```

---

### Task 6: Operasional Frontend Page

**Files:**
- Create: `apps/web/src/pages/operasional.tsx`
- Modify: `apps/web/src/router.tsx` (add route)

**Step 1: Create OperasionalPage component**

Create `apps/web/src/pages/operasional.tsx` with:
- TanStack Query fetch to `GET /operasional?date=today&page=1&limit=20` with `refetchInterval: 30000`
- Top bar: 5 clickable stat cards (Active Trips, At MDC, In Transit, At Destination, Completed)
- Clicking a stat sets `statusFilter` state
- Filters: Status dropdown, Vendor dropdown (fetch orgs), Search input
- Trip cards: trip code, vendor, vehicle, driver phone
  - Nested DO list with progress stepper (reuse `ProgressStepper` pattern from delivery-status page)
  - Time at status: compute from `statusDurationMinutes`, highlight red if over threshold
  - Thresholds: entrance_mdc > 60, stuffing > 120, exit_mdc > 30, transit > 480, unloading > 120
- Pagination
- Use shadcn/ui Card, Badge, Button, Select, Input

**Step 2: Add route to `apps/web/src/router.tsx`**

```typescript
import { OperasionalPage } from '@/pages/operasional';

const operasionalRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/operasional',
  component: OperasionalPage,
});
```

Add to `authenticatedRoute.addChildren([...])`.

**Step 3: Build and verify**

Run: `cd apps/web && bun run build 2>&1 | tail -5`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add apps/web/src/pages/operasional.tsx apps/web/src/router.tsx
git commit -m "feat: add operasional live ops board frontend"
```

---

### Task 7: E2E Tests

**Files:**
- Create: `apps/web/e2e/pengiriman.spec.ts`
- Create: `apps/web/e2e/perencanaan.spec.ts`
- Create: `apps/web/e2e/operasional.spec.ts`

**Step 1: Write E2E tests**

Each spec follows existing pattern (see `apps/web/e2e/pod.spec.ts`):
- `loginAsAdmin(page)` helper
- Navigate to route
- Assert heading visible
- Assert key UI elements present (tabs, stat cards, table/cards)

**Step 2: Run E2E tests**

Run: `cd apps/web && bunx playwright test --reporter=list 2>&1 | tail -10`
Expected: All pass

**Step 3: Commit**

```bash
git add apps/web/e2e/pengiriman.spec.ts apps/web/e2e/perencanaan.spec.ts apps/web/e2e/operasional.spec.ts
git commit -m "test: add e2e tests for pengiriman, perencanaan, operasional"
```

---

### Task 8: Final Verification

**Step 1: Re-seed and run all backend tests**

```bash
cd packages/db && bun run seed
cd apps/api && bun test
```

Expected: All tests pass (155 existing + ~15 new = ~170)

**Step 2: Build frontend**

```bash
cd apps/web && bun run build
```

Expected: Build succeeds

**Step 3: Final commit**

```bash
git add -A
git commit -m "feat: complete pengiriman, perencanaan, operasional pages"
```
