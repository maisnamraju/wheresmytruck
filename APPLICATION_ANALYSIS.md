# Where's My Truck (WMT) — Application Analysis

## Tech Stack

- **Frontend:** React 18 + Vite + TanStack Router + shadcn/ui + Tailwind CSS
- **Backend:** Elysia (Bun-native) + Drizzle ORM + PostgreSQL + Redis
- **Storage:** Garage (S3-compatible) for documents/photos
- **Monorepo:** Bun Workspaces (`apps/api`, `apps/web`, `packages/db`, `packages/shared`, `packages/s3`)

---

## User Roles & Flows

### 1. FFI Admin (`ffi_admin`) — Full System Control

**Access:** Everything

**Flow:**

- Login → Dashboard (KPIs: order counts, confirmation rates, truck utilization, delivery rates)
- **Master Data Management:** CRUD for Organizations, Users, Vehicles, Plants, Distributors
- **Allocations:** Import orders via CSV, view/export allocations, assign to transporters
- **Confirmations:** View all transporter confirmations
- **Delivery Tracking:** Monitor real-time status of all shipments (9-stage state machine)
- **POD Verification:** Review submitted Proof of Delivery documents → verify or reject
- **Cost Claim Review:** Approve/reject vendor cost claims (toll, overnight, other)
- **Dashboards:** Pengiriman (shipping by mode: darat/laut/udara), Perencanaan (planning/capacity), Operasional (real-time ops)

### 2. FFI Planner (`ffi_planner`) — Order Allocation & Planning

**Access:** Allocations, confirmations, tracking, dashboards (no master data management)

**Flow:**

- Login → Dashboard
- **Allocations:** Import allocation CSV batches (morning/evening), export filtered data
- **Confirmations:** Monitor transporter responses (confirmed/not_confirmed/expired)
- **Tracking:** Unified search across all orders by DO number, vehicle plate, trip code
- **Planning:** Capacity utilization, vendor allocation trends, unallocated order counts

### 3. Vendor Planner (`vendor_planner`) — Transporter Operations (Scoped to own org)

**Access:** Own organization's allocations, confirmations, trips, cost claims

**Flow:**

- Login → Dashboard (org-scoped KPIs)
- **View Allocations:** See orders allocated to their transporter organization
- **Confirm Allocations:** Accept/reject with logistics details — vehicle assignment, pickup date/time, ETA at MDC, sea freight vessel details
- **Trip Management:** View consolidated trips for their fleet
- **Cost Claims:** Submit claims (toll, overnight, other) with supporting documents uploaded to S3
- **Tracking:** Monitor their org's deliveries in real-time

### 4. Driver (`driver`) — Field Delivery Operations (Scoped to own org)

**Access:** Assigned trips, delivery status updates, POD submission

**Flow:**

- Login → View assigned trips
- **Delivery Status Updates:** Progress through the state machine:
  1. `planned` → `entrance_mdc` (arrive at warehouse)
  2. `stuffing_start` → `stuffing_finish` (loading)
  3. `exit_mdc` (leave warehouse)
  4. `arrival_destination` (reach distributor)
  5. `unloading_start` → `unloading_finish` → `completed`
- **POD Submission:** Upload photo of signed delivery document
- **Status:** Each transition is audited with user ID and timestamp

### 5. Krani (`krani`) — Warehouse Operator at MDC Cikarang (Scoped to own org)

**Access:** MDC entrance/exit operations, stuffing tracking

**Flow:**

- Login → Delivery Status view (filtered to MDC operations)
- **Entrance MDC:** Verify vehicle plate, check driver documents (KTP, SIM, STNK, KIR), capture truck photo via camera
- **Stuffing:** Record stuffing start/finish times
- **Exit MDC:** Record exit volume, verify exit vehicle number
- All actions create immutable audit log entries

---

## Delivery Status State Machine

```
planned → entrance_mdc → stuffing_start → stuffing_finish → exit_mdc → arrival_destination → unloading_start → unloading_finish → completed
```

Each transition is enforced server-side with valid transition rules and logged in `delivery_status_logs`.

---

## Order Lifecycle

```
Delivery Order Created
  ↓
Allocation (CSV import, assigned to transporter, batch: morning/evening)
  ↓
Confirmation (vendor planner accepts, assigns vehicle/driver/ETA)
  ↓  (auto-expires after 24-48h if no response)
Trip Created (groups multiple DOs into one shipment)
  ↓
Delivery Status Tracking (9-stage state machine)
  ↓
POD Submitted (driver uploads signed delivery photo)
  ↓
POD Verified (admin reviews)
  ↓
Cost Claims (vendor submits toll/overnight expenses → admin reviews)
```

---

## Key Pages

| Route | Purpose |
| --- | --- |
| `/login` | Email/password authentication |
| `/dashboard` | KPI cards + live tracking table |
| `/master/*` | CRUD for orgs, users, vehicles, distributors, plants |
| `/allocations` | Order allocation list + CSV import/export |
| `/confirmations` | Transporter confirmation management |
| `/delivery-status` | Real-time state machine tracking |
| `/pod` | Proof of Delivery submission & verification |
| `/cost-claims` | Expense claim submission & review |
| `/pengiriman/darat` | Land shipment dashboard |
| `/pengiriman/laut` | Sea shipment dashboard |
| `/perencanaan` | Capacity planning & forecasting |
| `/operasional` | Real-time operational metrics |

---

## API Endpoints

### Authentication

```
POST /api/auth/login       → { accessToken, user }
POST /api/auth/refresh     → { accessToken } (via httpOnly cookie)
POST /api/auth/logout      → clears cookie
GET  /api/auth/me          → current user info (requires auth)
```

### Master Data CRUD (Organizations, Users, Vehicles, Distributors, Plants)

```
GET    /api/{resource}       [page, limit, search, sort, order]
POST   /api/{resource}       (admin only)
GET    /api/{resource}/:id
PATCH  /api/{resource}/:id   (admin only)
DELETE /api/{resource}/:id   (soft delete: isActive=false, admin only)
```

### Allocations

```
GET  /api/allocations              [page, limit, dateFrom, dateTo, status, transporterOrgId]
GET  /api/allocations/:id
POST /api/allocations/import       [CSV file upload] (ffi_admin, ffi_planner)
GET  /api/allocations/export/csv   [export with filters]
```

### Confirmations

```
GET   /api/confirmations       [page, limit, category, status, allocationDate]
POST  /api/confirmations       { allocationId, vehicleId, pickupDate, etc }
PATCH /api/confirmations/:id
GET   /api/confirmations/:id
```

### Delivery Statuses

```
GET   /api/delivery-status                          [page, limit, status, tripId, category]
POST  /api/delivery-status/transition               { deliveryStatusId, toStatus, metadata }
PATCH /api/delivery-status/:id/entrance-mdc         [entrance data with photo]
PATCH /api/delivery-status/:id/stuffing-start
PATCH /api/delivery-status/:id/stuffing-finish
PATCH /api/delivery-status/:id/exit-mdc
PATCH /api/delivery-status/:id/arrival
PATCH /api/delivery-status/:id/unloading
GET   /api/delivery-status/:id/logs                 [audit trail]
```

### Tracking

```
GET /api/tracking   [page, limit, dateFrom, dateTo, status, search, orgId]
```

### POD Documents

```
GET   /api/pod              [page, limit, status]
POST  /api/pod              { deliveryOrderId, documentKey, vendorOrgId }
PATCH /api/pod/:id/verify   (admin only)
PATCH /api/pod/:id/reject   { rejectionReason }
```

### Cost Claims

```
GET   /api/cost-claims              [page, limit, status, claimType]
POST  /api/cost-claims              { tripId, claimType, amount, documentKeys }
PATCH /api/cost-claims/:id/review   { status, reviewNotes } (admin only)
```

### Dashboards

```
GET /api/dashboard/stats   [dateFrom, dateTo, orgId]
GET /api/pengiriman        [mode: 'darat'|'laut'|'udara', stage, page, limit]
GET /api/perencanaan       [startDate, endDate]
GET /api/operasional
```

### Uploads

```
POST /api/uploads/presign       { bucket, key, contentType } → pre-signed PUT URL
GET  /api/uploads/generate-key  → unique S3 key
```

---

## Database Models

### Master Data

| Table | Purpose |
| --- | --- |
| `organizations` | Shipper/Transporter companies (type, code, name, isActive) |
| `users` | All users with role and optional org scoping |
| `vehicles` | Fleet vehicles (plate, type, capacity in CBM & kg) |
| `plants` | Manufacturing plants/distribution centers with coordinates |
| `distributors` | End destination distributors with coordinates |

### Order Lifecycle

| Table | Purpose |
| --- | --- |
| `delivery_orders` | Customer orders (DO number, category: GT_LAND/GT_SEA/MT/STO, volume, weight) |
| `allocations` | Assignment of orders to transporters (date, batch, status) |
| `confirmations` | Transporter acceptance with logistics details (vehicle, pickup, ETA) |

### Trip & Delivery

| Table | Purpose |
| --- | --- |
| `trips` | Consolidated shipment (trip code, vehicle, driver, status) |
| `trip_orders` | Junction table linking trips to delivery orders |
| `delivery_statuses` | State machine tracking (9 states with detailed metadata per stage) |
| `delivery_status_logs` | Immutable audit log of all status transitions |

### Financial & Documentation

| Table | Purpose |
| --- | --- |
| `pod_documents` | Proof of Delivery (document key, status: submitted/verified/rejected) |
| `cost_claims` | Vendor expense claims (type: overnight/toll/other, amount, documents) |

---

## Document Storage (S3/Garage)

| Bucket | Purpose |
| --- | --- |
| `pod-documents/` | Signed delivery photos (`{orgId}/{doNumber}/{timestamp}.jpg`) |
| `truck-photos/` | Vehicle entrance photos at MDC (`{orgId}/{vehiclePlate}/{timestamp}.jpg`) |
| `driver-docs/` | Driver ID verification — KTP, SIM, STNK, KIR (`{driverId}/{docType}.jpg`) |
| `exports/` | CSV exports with 24h TTL (`{userId}/{exportType}_{timestamp}.csv`) |

All uploads use pre-signed URLs — the browser uploads directly to Garage, bypassing the backend.

---

## Authentication & Authorization

- **JWT-based:** 15-minute access tokens + 7-day refresh tokens (httpOnly cookie)
- **Password hashing:** `Bun.password.hash` (bcrypt)
- **RBAC:** Elysia macros (`@auth`, `@role(['role1', 'role2'])`)
- **Org scoping:** Vendor users (vendor_planner, driver, krani) are automatically scoped to their organization's data

---

## Infrastructure

| Service | Port | Purpose |
| --- | --- | --- |
| PostgreSQL 16 | 5432 | Primary database (db: wmt, user: wmt) |
| Redis 7 | 6379 | KPI caching, WebSocket pub-sub |
| Garage | 3900 (S3), 3902 (admin) | S3-compatible object storage |
| API (Elysia) | 3000 | Backend server |
| Web (Vite) | 5173 | Frontend dev server |

---

## Project Phases

| Phase | Feature | Status |
| --- | --- | --- |
| 1 | Foundation, Auth, Master Data | Complete |
| 2 | Order Allocation Lifecycle | Complete |
| 3 | Delivery Tracking (Real-time) | Complete |
| 4 | Real-time Dashboard (KPIs) | Complete |
| 5 | POD & Cost Management | Complete |
| 6 | Mobile App (Field Ops) | Planned |
