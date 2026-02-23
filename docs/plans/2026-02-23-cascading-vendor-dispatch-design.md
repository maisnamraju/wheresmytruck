# Cascading Vendor Dispatch for Consignment Planning

**Date:** 2026-02-23
**Status:** Approved
**Feature:** Priority-based cascading vendor selection for consignment plan dispatch

## Overview

Replace the current "broadcast to all vendors simultaneously" approach with a priority-based cascading system. After selecting a vehicle recommendation, the sender sees a list of transporter vendors with their historical average delivery times. The sender assigns a priority order per vehicle slot, and the system sends offers sequentially — if a vendor doesn't confirm within 1 hour, the system auto-escalates to the next vendor in the queue.

## Requirements

1. After saving a draft plan, sender sees all transporter orgs with avg delivery times
2. Sender assigns vendor priority order **per vehicle slot** (drag-reorder)
3. System dispatches to first-priority vendor per slot (creates broadcast_order)
4. **1-hour timeout** — auto-escalates to next vendor if no confirmation
5. Sender can **manually escalate** (skip current vendor) or wait for auto-escalation
6. Average delivery time is **auto-calculated** from historical trip data (global, not route-scoped)
7. Current **claim → confirm** flow for vendors stays unchanged
8. **All transporter organizations** shown in vendor list (no filtering by capability)

## Approach

**Approach 1 (Selected):** New `broadcast_queues` table to manage vendor priority per slot. Only one `broadcast_order` is active per slot at a time. A cron job handles auto-escalation every minute.

Alternatives considered:
- Inline priority on broadcast_orders (overloads existing table)
- Redis delayed jobs (overkill for 1-hour granularity)

## Data Model

### New Table: `broadcast_queues`

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK) | |
| `consignmentPlanId` | UUID (FK → consignment_plans) | Parent plan |
| `slotIndex` | INTEGER | Vehicle slot (0, 1, 2...) matching optimization result vehicles array |
| `vehicleTypeId` | UUID (FK → vehicle_types) | Vehicle type for this slot |
| `vendorOrgId` | UUID (FK → organizations) | Target transporter org |
| `priority` | INTEGER | 1 = first, 2 = second, etc. |
| `status` | VARCHAR(20) | `pending` / `active` / `expired` / `skipped` / `confirmed` |
| `broadcastOrderId` | UUID (FK → broadcast_orders, nullable) | Links to actual broadcast_order when active |
| `activatedAt` | TIMESTAMP (nullable) | When this entry became the active offer |
| `expiresAt` | TIMESTAMP (nullable) | When auto-escalation triggers (activatedAt + 1 hour) |
| `createdAt` | TIMESTAMP | |

**Indexes:**
- `(consignmentPlanId, slotIndex, priority)` — unique composite
- `status`
- `expiresAt`

### Changes to Existing Tables

- **broadcast_orders**: Add `slotIndex` (INTEGER) and `broadcastQueueId` (UUID FK → broadcast_queues, nullable)
- No changes to consignment_plans or consignment_plan_items

### New Shared Enum

```typescript
BroadcastQueueStatus = 'pending' | 'active' | 'expired' | 'skipped' | 'confirmed'
```

## Average Delivery Time Calculation

Query transporter orgs with average time from `entrance_mdc` to `completed` status across all their historical trips:

```sql
SELECT
  o.id as org_id,
  o.name as org_name,
  AVG(EXTRACT(EPOCH FROM (completed.timestamp - entrance.timestamp)) / 3600) as avg_delivery_hours,
  COUNT(DISTINCT t.id) as total_completed_trips
FROM organizations o
LEFT JOIN trips t ON t.transporter_org_id = o.id AND t.status = 'completed'
LEFT JOIN delivery_statuses entrance ON entrance.trip_id = t.id AND entrance.status = 'entrance_mdc'
LEFT JOIN delivery_statuses completed ON completed.trip_id = t.id AND completed.status = 'completed'
WHERE o.type = 'transporter'
GROUP BY o.id, o.name
```

Vendors with no history return `null` avg and `0` completed trips.

## API Design

### New Endpoints

**GET `/consignment/vendors`**
- Returns all transporter orgs with avg delivery times
- Auth: SENDER_ROLES
- Response:
```json
[
  { "orgId": "uuid", "orgName": "PT Transporter A", "avgDeliveryHours": 18.5, "completedTrips": 42 },
  { "orgId": "uuid", "orgName": "PT New Carrier", "avgDeliveryHours": null, "completedTrips": 0 }
]
```

**POST `/consignment/plans/:id/dispatch`**
- Replaces current broadcast endpoint
- Auth: SENDER_ROLES
- Request:
```json
{
  "deliveryDate": "2026-02-25",
  "vendorPriorities": [
    { "slotIndex": 0, "vendors": ["org-id-1", "org-id-2", "org-id-3"] },
    { "slotIndex": 1, "vendors": ["org-id-2", "org-id-1"] }
  ]
}
```
- Creates broadcast_queue entries for all vendors, all slots
- Activates priority-1 entries, creates broadcast_orders for first round
- Updates plan status to `broadcasting`

**POST `/consignment/plans/:id/slots/:slotIndex/escalate`**
- Manual escalation — skips current vendor, activates next
- Auth: SENDER_ROLES
- Marks current active entry as `skipped`, expires broadcast_order, activates next

**GET `/consignment/plans/:id/dispatch-status`**
- Returns current queue state per slot
- Auth: SENDER_ROLES
- Response includes queue entries with status, countdown timer, vendor info

### Modified Endpoints

- **POST `/consignment/plans/:id/confirm`** — still creates delivery order, no longer triggers broadcast
- **POST `/consignment/plans/:id/broadcast`** — deprecated, replaced by `/dispatch`

## Frontend UX

### Vendor Priority Selection (after saving draft, before dispatch)

Per vehicle slot, display a reorderable vendor table:

| # | Vendor | Avg Time | Trips | Drag |
|---|--------|----------|-------|------|
| 1 | PT Transporter A | 18.5 hrs | 42 | ≡ |
| 2 | PT Transporter B | 22.1 hrs | 15 | ≡ |
| 3 | PT Transporter C | No data | 0 | ≡ |

- Default sort: avg delivery time ascending (fastest first), no-data vendors at bottom
- Drag-reorderable rows per slot
- Checkbox per vendor to include/exclude
- At least 1 vendor required per slot
- Delivery date picker
- "Confirm & Start Dispatch" button

### Dispatch Status View (after dispatching)

Per slot, show queue status:

| Vendor | Priority | Status | Action |
|--------|----------|--------|--------|
| PT Transporter A | 1 | Active (expires in 42 min) | [Skip] |
| PT Transporter B | 2 | Pending | — |
| PT Transporter C | 3 | Pending | — |

- Active entry shows countdown timer and "Skip" button
- Confirmed slots show green checkmark
- Expired entries show strikethrough
- Poll every 30 seconds for updates

## Cron Job: Broadcast Queue Escalation

**File:** `apps/api/src/cron/broadcast-queue-escalation.ts`
**Interval:** Every 1 minute

**Logic:**
1. Find `broadcast_queues` where `status = 'active'` AND `expiresAt < NOW()`
2. For each expired entry:
   a. Set status to `expired`
   b. Set corresponding `broadcast_order` status to `expired`
   c. Find next entry for same `(consignmentPlanId, slotIndex)` with `status = 'pending'`, lowest priority
   d. If found: activate it, set `expiresAt = NOW() + 1 hour`, create new `broadcast_order`
   e. If not found: all vendors exhausted for this slot — log warning
3. Check if ALL slots for a plan have status `confirmed` → update plan status to `fulfilled`

## Edge Cases

- **All vendors exhausted:** Slot has no more pending vendors. Plan stays in `broadcasting`. Sender can re-dispatch with new vendors.
- **Vendor claims after expiry:** Rejected — broadcast_order is already expired.
- **Multiple slots:** Each slot operates independently with its own queue.
- **All slots confirmed:** Plan auto-transitions to `fulfilled`.

## Seed Data for QA

### Transporter Organizations (3 vendors)
- **PT Fast Logistics** — fast, reliable (avg ~16 hours, 30 trips)
- **PT Reliable Transport** — steady, high volume (avg ~22 hours, 45 trips)
- **PT New Carrier** — new vendor (0 trips, no data)

### Historical Trip Data
- 30 completed trips for PT Fast Logistics with delivery_status timestamps producing ~16 hour average
- 45 completed trips for PT Reliable Transport producing ~22 hour average
- 0 trips for PT New Carrier

### Sample Consignment Plan
- Draft plan with 2 vehicle slots (1x Tronton Wingbox + 1x CDD) ready for dispatch testing
