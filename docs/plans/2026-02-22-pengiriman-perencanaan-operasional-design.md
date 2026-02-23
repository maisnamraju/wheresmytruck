# Pengiriman, Perencanaan & Operasional Pages — Design Document

**Date:** 2026-02-22
**Status:** Approved

## Context

The sidebar navigation defines five routes that have no page implementations:
- `/pengiriman/darat`, `/pengiriman/laut`, `/pengiriman/udara`
- `/perencanaan`
- `/operasional`

The Pesanan section keeps its existing sub-pages (Allocations, Confirmations, Delivery Status, POD, Cost Claims) unchanged.

All new pages are **read-only aggregation views** over existing database tables. No new DB tables or migrations are needed.

---

## 1. Pengiriman (Darat / Laut / Udara)

### Purpose

End-to-end pipeline view of all shipments filtered by transport mode. Shows the full lifecycle from allocation through delivery completion for a given category.

### Category Mapping

| Route | DB Categories | Description |
|-------|--------------|-------------|
| `/pengiriman/darat` | `GT_LAND`, `MT`, `STO` | All land-based transport |
| `/pengiriman/laut` | `GT_SEA` | Sea freight |
| `/pengiriman/udara` | *(none yet)* | Future air freight — renders empty state |

### Layout

Three stacked sections:

#### 1a. Summary Bar — 4 stat cards

| Card | Source |
|------|--------|
| Pending Allocations | `allocations` where status = `pending`, joined to `delivery_orders` filtered by category |
| Confirmed | `allocations` where status = `confirmed`, same category filter |
| In Transit | `delivery_statuses` where currentStatus in (`entrance_mdc`..`unloading_finish`), joined to `delivery_orders` by category |
| Completed Today | `delivery_statuses` where currentStatus = `completed` and completedAt = today, same join |

#### 1b. Pipeline Tabs

Horizontal tab row: **Allocation** | **Confirmation** | **In Delivery** | **Completed**

Each tab filters the table below to show DOs in that lifecycle stage.

#### 1c. Table

Paginated, sortable. Columns:

| Column | Source |
|--------|--------|
| DO Number | `delivery_orders.doNumber` |
| Distributor | `distributors.name` |
| Plant | `plants.name` |
| Volume (CBM) | `delivery_orders.volumeCbm` |
| Weight (KG) | `delivery_orders.weightKg` |
| Status | Derived from allocation status or delivery status |
| Vehicle | `confirmations.vehicleId` → `vehicles.plateNumber` (if confirmed) |
| Updated At | Most recent timestamp across allocation/confirmation/delivery status |

### Backend Endpoint

```
GET /api/pengiriman
  Query: mode (darat|laut|udara), stage (allocation|confirmation|delivery|completed), page, limit
  Auth: auth: true
```

**Response shape:**
```typescript
{
  stats: {
    pendingAllocations: number;
    confirmed: number;
    inTransit: number;
    completedToday: number;
  };
  data: {
    id: string;           // allocation or delivery status ID
    deliveryOrderId: string;
    doNumber: string;
    distributorName: string;
    plantName: string;
    volumeCbm: number | null;
    weightKg: number | null;
    category: string;
    status: string;
    vehiclePlate: string | null;
    updatedAt: string;
  }[];
  total: number;
  page: number;
  limit: number;
}
```

**Mode → category filter:**
- `darat` → `category IN ('GT_LAND', 'MT', 'STO')`
- `laut` → `category = 'GT_SEA'`
- `udara` → returns empty (no categories mapped)

**Stage → lifecycle filter:**
- `allocation` → DOs with allocation status = `pending`
- `confirmation` → DOs with allocation status = `confirmed` but no delivery status beyond `planned`
- `delivery` → DOs with delivery_statuses.currentStatus in active states (entrance_mdc through unloading_finish)
- `completed` → DOs with delivery_statuses.currentStatus = `completed`

### Frontend Component

Single shared component `PengirimanPage` that receives a `mode` prop. Three route entries each render `<PengirimanPage mode="darat" />`, etc.

---

## 2. Perencanaan (Capacity Planning)

### Purpose

Calendar view helping FFI planners see upcoming allocation load per vendor, vehicle availability, and capacity utilization across a date range.

### Layout

Three sections:

#### 2a. Date Range Selector + Summary Bar

- Date picker defaulting to current week (Mon–Sun)
- 3 stat cards:
  - **Total DOs This Period** — count of delivery orders with allocations in the date range
  - **Allocated** — count where allocation status != `pending`
  - **Unallocated** — count where allocation status = `pending`
- Vehicle utilization: `X of Y vehicles assigned` (vehicles with active trips in period vs total active vehicles)

#### 2b. Capacity Grid (main content)

| | Mon 24 | Tue 25 | Wed 26 | Thu 27 | Fri 28 |
|---|---|---|---|---|---|
| **PT Maersk** | 5 DOs / 42 CBM | 3 DOs / 28 CBM | ... | ... | ... |
| **PT Logistik** | 2 DOs / 15 CBM | ... | ... | ... | ... |

- Rows = transporter organizations
- Columns = days in selected range
- Cells = allocation count + total volume (CBM)
- Color coding based on vendor vehicle capacity:
  - Green: allocated CBM < 70% of total vehicle CBM capacity
  - Yellow: 70–90%
  - Red: > 90%

#### 2c. Detail Panel (right sidebar, collapsible)

Clicking a cell shows:
- List of specific DOs allocated to that vendor on that day (DO number, distributor, volume)
- Vendor's vehicles with status: `assigned` (has trip that day) or `available`
- Quick stats: total CBM capacity, allocated CBM, remaining CBM

### Backend Endpoint

```
GET /api/perencanaan
  Query: startDate (YYYY-MM-DD), endDate (YYYY-MM-DD)
  Auth: role: ['ffi_admin', 'ffi_planner']
```

**Response shape:**
```typescript
{
  summary: {
    totalDOs: number;
    allocated: number;
    unallocated: number;
    vehiclesAssigned: number;
    vehiclesTotal: number;
  };
  vendors: {
    orgId: string;
    orgName: string;
    totalCapacityCbm: number;  // sum of all org's active vehicles' capacityCbm
    days: {
      date: string;            // YYYY-MM-DD
      allocationCount: number;
      allocatedCbm: number;
    }[];
  }[];
}
```

**Detail sub-endpoint:**
```
GET /api/perencanaan/:orgId/details
  Query: date (YYYY-MM-DD)
  Auth: role: ['ffi_admin', 'ffi_planner']
```

Returns the specific DOs and vehicle availability for that vendor on that day.

---

## 3. Operasional (Live Operations Board)

### Purpose

Real-time view of today's active operations. Shows which trucks are where, what's running late, and what needs attention. Designed for ops managers who need to monitor and act.

### Layout

Two sections:

#### 3a. Top Bar — Live Stats (auto-refresh every 30s)

5 clickable stat cards:

| Card | Filter | Count Source |
|------|--------|-------------|
| Active Trips | All today's trips | trips created today or with active delivery statuses today |
| At MDC | entrance_mdc, stuffing_start, stuffing_finish | delivery_statuses with these statuses |
| In Transit | exit_mdc | delivery_statuses at exit_mdc |
| At Destination | arrival_destination, unloading_start, unloading_finish | delivery_statuses at these statuses |
| Completed Today | completed (today) | completedAt = today |

Clicking a stat card filters the list below.

#### 3b. Operations List

**Filters:** Status dropdown, Vendor (organization) dropdown, Search by DO number or trip code.

**Card layout per trip:**

```
┌────────────────────────────────────────────────────┐
│ TRIP-20260222001          PT Maersk Indonesia       │
│ B 1234 XYZ               Driver: 081234567890      │
│────────────────────────────────────────────────────│
│ DO 814536650 → Jakarta Distributor    [●●●○○○○○○]  │
│ DO 814536651 → Surabaya Distributor   [●●●●●○○○○]  │
│────────────────────────────────────────────────────│
│ Current: Stuffing Start   ⏱ 1h 32m at this step   │
│                                        [Next Action]│
└────────────────────────────────────────────────────┘
```

- Progress stepper (reuse from delivery-status page)
- **Time at current status** — highlight red if exceeds threshold:
  - entrance_mdc: > 1h
  - stuffing (start or finish): > 2h
  - exit_mdc: > 30m
  - in transit: > 8h
  - unloading: > 2h
- Sort options: Most recent update (default), Longest waiting, Trip code

### Backend Endpoint

```
GET /api/operasional
  Query: date (YYYY-MM-DD, defaults to today), status, vendorId, search, page, limit
  Auth: auth: true
```

**Response shape:**
```typescript
{
  stats: {
    activeTrips: number;
    atMdc: number;
    inTransit: number;
    atDestination: number;
    completedToday: number;
  };
  data: {
    tripId: string;
    tripCode: string;
    vendorName: string;
    vehiclePlate: string;
    driverPhone: string | null;
    deliveryOrders: {
      deliveryOrderId: string;
      doNumber: string;
      distributorName: string;
      currentStatus: string;
      statusUpdatedAt: string;  // timestamp of most recent status change
    }[];
    overallStatus: string;      // worst (earliest) status among the trip's DOs
    statusDurationMinutes: number; // minutes at current status
  }[];
  total: number;
  page: number;
  limit: number;
}
```

Vendor-scoped for `vendor_planner` and `driver` roles (only their org's trips).

---

## 4. Pesanan (Orders)

**No changes.** Keeps existing sub-links and pages:
- `/allocations` — Allocation list with CSV import/export
- `/confirmations` — Vendor confirmation forms
- `/delivery-status` — 8-step delivery tracking
- `/pod` — Proof of Delivery submission + verification
- `/cost-claims` — Additional cost claim workflow

---

## New Work Summary

| Item | Route | Backend | Frontend |
|------|-------|---------|----------|
| Pengiriman Darat | `/pengiriman/darat` | `GET /api/pengiriman` | `PengirimanPage` (shared) |
| Pengiriman Laut | `/pengiriman/laut` | Same endpoint | Same component, `mode="laut"` |
| Pengiriman Udara | `/pengiriman/udara` | Same endpoint | Same component, empty state |
| Perencanaan | `/perencanaan` | `GET /api/perencanaan`, `GET /api/perencanaan/:orgId/details` | `PerencanaanPage` |
| Operasional | `/operasional` | `GET /api/operasional` | `OperasionalPage` |

**Totals:** 4 new API endpoints, 5 new routes (3 share one component), 0 new DB tables.

All endpoints are read-only aggregations. No writes, no state changes, no new migrations.

---

## Design Decisions

1. **Shared PengirimanPage component** — Darat/Laut/Udara differ only by category filter, not layout. One component with a `mode` prop avoids duplication.
2. **Udara as empty state** — No air freight category exists in the DB. Show a clean "Coming soon" state rather than hiding the nav item.
3. **Perencanaan restricted to FFI roles** — Only `ffi_admin` and `ffi_planner` can see capacity planning. Vendors see their own allocations through existing pages.
4. **Operasional auto-refresh** — 30s polling via TanStack Query's `refetchInterval` rather than WebSocket, keeping it simple. Can upgrade to WS later.
5. **Time-at-status thresholds** — Hardcoded in frontend constants. Can be made configurable later if needed.
6. **No new DB tables** — All views aggregate existing data. This keeps the schema stable and avoids migration risk.
