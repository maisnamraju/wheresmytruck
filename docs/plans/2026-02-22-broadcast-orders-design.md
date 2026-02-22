# Broadcast Orders — Design Document

**Date:** 2026-02-22
**Status:** Approved

## Overview

Extend the consignment planning feature so that confirmed plans are split into per-vehicle broadcast orders visible to all vendor organizations. Vendors compete to claim orders on a first-come-first-served basis with automatic rebroadcasting on timeout.

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Data model | New `broadcast_orders` table | Clean separation from existing CSV allocation flow |
| Audience | Broadcast to all active vendor orgs | No manual vendor selection needed |
| Acceptance | First-come-first-served + planner reassign | Fast for vendors, planner retains override control |
| Splitting | One broadcast order per vehicle slot | Different vendors can claim different slots from the same plan |
| Claim flow | Claim first, details within 1 hour | Low friction to accept, deadline ensures details are filled |
| Unclaimed timeout | 2 hours, auto-rebroadcast | Orders keep cycling until picked up |
| Real-time notifications | Polling for now | WebSocket push can be layered on later |
| Integration | Creates allocation + confirmation + trip on confirm | Zero changes to downstream delivery tracking, POD, cost claims |

## Data Model

### New table: `broadcast_orders`

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | PK |
| `broadcast_code` | varchar(50) | Unique code, e.g. `BRD-20260222-001` |
| `consignment_plan_id` | uuid FK | Links back to the source plan |
| `delivery_order_id` | uuid FK | The DO created from the plan |
| `vehicle_type_id` | uuid FK | Required vehicle type for this slot |
| `vehicle_type_code` | varchar(20) | Denormalized for display |
| `vehicle_type_name` | varchar(100) | Denormalized for display |
| `plant_id` | uuid FK | Origin |
| `distributor_id` | uuid FK | Destination |
| `category` | varchar(20) | GT_LAND, GT_SEA, MT, STO |
| `weight_kg` | numeric(12,4) | Weight for this vehicle slot |
| `volume_cbm` | numeric(12,6) | Volume for this vehicle slot |
| `delivery_date` | date | Planned delivery date |
| `status` | varchar(20) | `open`, `claimed`, `confirmed`, `expired` |
| `claimed_by_org_id` | uuid FK nullable | Vendor org that claimed it |
| `claimed_by_user_id` | uuid FK nullable | User who claimed it |
| `claimed_at` | timestamptz nullable | When it was claimed |
| `details_deadline` | timestamptz nullable | `claimed_at + 1 hour` |
| `round` | integer | Broadcast round (starts at 1, increments on rebroadcast) |
| `expires_at` | timestamptz | When this round expires (created_at + 2 hours) |
| `created_by` | uuid FK | Planner who created it |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

### Indexes

- `broadcast_orders_status_idx` on `status`
- `broadcast_orders_consignment_plan_id_idx` on `consignment_plan_id`
- `broadcast_orders_delivery_order_id_idx` on `delivery_order_id`
- `broadcast_orders_claimed_by_org_id_idx` on `claimed_by_org_id`
- `broadcast_orders_expires_at_idx` on `expires_at`
- `broadcast_orders_delivery_date_idx` on `delivery_date`

### Status lifecycle

```
open ──(vendor claims)──→ claimed ──(vendor fills details within 1h)──→ confirmed
  │                          │
  │ (2h no claim)            │ (1h no details)
  ↓                          ↓
expired ──(auto)──→ open (round+1)    open (round+1, unclaim)
```

### New constants

```typescript
export const BroadcastOrderStatus = {
  OPEN: 'open',
  CLAIMED: 'claimed',
  CONFIRMED: 'confirmed',
  EXPIRED: 'expired',
} as const;
```

### Consignment plan status update

```
draft → ordered → broadcasting → fulfilled
```

New statuses: `broadcasting` (broadcast orders created), `fulfilled` (all broadcast orders confirmed).

## API Endpoints

### POST /api/consignment/plans/:id/broadcast

Create broadcast orders from a confirmed plan.

- **Role:** `ffi_admin`, `ffi_planner`
- **Body:** `{ deliveryDate: string }`
- **Behavior:**
  - Validates plan status is `ordered`
  - Reads optimization result, creates one broadcast order per vehicle in the result
  - Weight/volume split proportionally across vehicle slots
  - Sets `expires_at = now + 2h`, `round = 1`, `status = open`
  - Updates plan status to `broadcasting`
- **Returns:** Array of created broadcast orders

### GET /api/broadcast-orders

List broadcast orders with pagination and filters.

- **Role:** all authenticated
- **Query:** `page`, `limit`, `status`, `category`, `deliveryDate`
- **Scoping:**
  - `vendor_planner`: sees all `open` orders + orders claimed/confirmed by their org
  - `ffi_admin`/`ffi_planner`: sees all orders

### GET /api/broadcast-orders/:id

Get single broadcast order with full details.

- **Role:** all authenticated

### POST /api/broadcast-orders/:id/claim

Vendor claims a broadcast order.

- **Role:** `vendor_planner`
- **Behavior:**
  - Atomic `UPDATE ... WHERE status = 'open'` to prevent race conditions
  - Sets `claimed_by_org_id`, `claimed_by_user_id`, `claimed_at`, `details_deadline = now + 1h`
  - Status: `open` → `claimed`
  - Returns 409 if already claimed

### POST /api/broadcast-orders/:id/confirm

Vendor fills in vehicle details to finalize.

- **Role:** `vendor_planner`
- **Body:** `{ vehiclePlate, pickupDate, pickupTime, etaMdc?, closingDate?, etdVessel? }`
- **Behavior:**
  - Validates `status = claimed` and `claimed_by_org_id` matches vendor
  - Validates not past `details_deadline`
  - Status: `claimed` → `confirmed`
  - Creates allocation record (status = `confirmed`)
  - Creates confirmation record (vehicle details)
  - Calls `createOrGroupTrip()` to create trip
  - If all broadcast orders for this plan are now confirmed, updates plan to `fulfilled`

### POST /api/broadcast-orders/:id/reassign

Planner reassigns a claimed order.

- **Role:** `ffi_admin`, `ffi_planner`
- **Body:** `{ reason?: string }`
- **Behavior:**
  - Unclaims the order, sets status back to `open`
  - Increments `round`, resets `expires_at = now + 2h`

## Cron Job: broadcast-order-expiry

Runs every 2 minutes.

1. **Expire unclaimed orders:** `status = 'open' AND expires_at < now` → set status to `expired`, create new broadcast order with `round + 1`, `status = open`, `expires_at = now + 2h`
2. **Expire unconfirmed claims:** `status = 'claimed' AND details_deadline < now` → set status to `expired`, rebroadcast with `round + 1`

## Frontend

### Planner: Broadcast action on plan detail

- "Broadcast to Vendors" button on plans with status `ordered`
- Dialog: shows vehicle slots, date picker for delivery date, confirm button
- Plan status badge updates to `broadcasting`

### New page: /broadcast-orders

**Planner view (ffi_admin, ffi_planner):**

| Column | Content |
|--------|---------|
| Broadcast Code | `BRD-20260222-001` |
| Plan Code | Link to consignment plan |
| Vehicle Type | e.g. CDD 12T |
| Route | Plant → Distributor |
| Delivery Date | 2026-02-22 |
| Status | Badge: open (blue), claimed (yellow), confirmed (green) |
| Vendor | Org name if claimed, "-" if open |
| Round | 1, 2, 3... |
| Time Left | Countdown |

Filters: status, category, delivery date, vendor org.
Row action: **Reassign** on claimed orders.

**Vendor planner view:**

- Shows all `open` orders (available to claim) + own org's claimed/confirmed
- **"Claim"** button on open rows
- **"Fill Details"** button on claimed rows → confirmation form (vehicle plate, pickup date/time, ETA)
- Countdown badge for details deadline

### Navigation

Add "Broadcast Orders" nav item visible to `ffi_admin`, `ffi_planner`, `vendor_planner`.

## Integration with Existing Flow

```
Consignment Plan → Broadcast Orders → Vendor Claims → Allocation + Confirmation + Trip
                                                        ↓
                                            (existing flow continues)
                                       Delivery Status → POD → Cost Claims
```

**Zero changes to:** delivery status tracking, POD, cost claims, driver mobile app, dashboards.

## Edge Cases

| Scenario | Behavior |
|----------|----------|
| Vendor claims but never fills details | 1h deadline expires → auto-rebroadcast |
| No vendor claims for 2h | Auto-rebroadcast, round increments |
| Planner reassigns a claimed order | Unclaim → rebroadcast, round increments |
| All vendors ignore indefinitely | Keeps rebroadcasting; planner sees round count climbing |
| Vendor's org becomes inactive | Inactive orgs filtered out of broadcast visibility |
| Multiple broadcast orders from same plan | Each independent; different vendors can claim different slots |
| Race condition on claim | Atomic DB update with `WHERE status = 'open'` — only one vendor wins |
