# Warehouse Receiving View Design

**Date**: 2026-02-23
**Status**: Approved
**Scope**: Extend delivery-status page for receiver_manager and receiver_assistant roles

## Overview

Add warehouse receiving capabilities to the existing `/delivery-status` page. Receiver roles see deliveries filtered to their managed distributors and can record receiving conditions (accepted, partial, rejected) with quantity breakdowns and reasons.

## Database Changes

### New table: `distributor_receivers`

Many-to-many mapping between distributors and receiver organizations.

| Column | Type | Description |
|--------|------|-------------|
| id | uuid PK | Primary key |
| distributorId | uuid FK → distributors | The distributor warehouse |
| receiverOrgId | uuid FK → organizations | The receiver org managing it |
| createdAt | timestamp | When mapped |

### New table: `delivery_receipts`

Records the receiving condition per delivery order.

| Column | Type | Description |
|--------|------|-------------|
| id | uuid PK | Primary key |
| deliveryOrderId | uuid FK → delivery_orders | Which DO |
| tripId | uuid FK → trips | Which trip delivered it |
| receivedBy | uuid FK → users | Receiver user who recorded |
| status | enum: accepted / partial / rejected | Overall receiving status |
| receivedQuantity | text | How much actually received OK |
| damagedQuantity | text | How much was damaged |
| missingQuantity | text | How much was missing |
| reason | text | Free-text explanation |
| photoKeys | text[] | Optional photo evidence of damage |
| createdAt | timestamp | When received |

## API Changes

### 1. Update `GET /delivery-status`

When authenticated user is `receiver_manager` or `receiver_assistant`:
- Filter deliveries to only DOs where `distributorId` is mapped to user's `organizationId` via `distributor_receivers`
- Return same trip-grouped data structure, scoped to their warehouses
- Auto-apply receiver filtering based on role (no explicit query param needed)

### 2. New: `POST /delivery-status/:deliveryOrderId/receive`

**Auth**: receiver_manager, receiver_assistant only

**Request body**:
```json
{
  "tripId": "uuid",
  "status": "accepted | partial | rejected",
  "receivedQuantity": "80 of 100 cases",
  "damagedQuantity": "15 cases",
  "missingQuantity": "5 cases",
  "reason": "Several boxes were wet from rain during transit",
  "photoKeys": ["upload-key-1"]
}
```

**Behavior**:
- Validates DO belongs to a distributor mapped to user's receiver org
- Creates `delivery_receipts` record
- All deliveries are marked as completed regardless of receipt status (goods physically arrived)
- Receipt records the discrepancy for reporting

### 3. New: `GET /delivery-receipts`

Returns all receipts for a receiver org's distributors. Used for history and reporting.

## Frontend Changes

### Delivery Status Page (`/delivery-status`)

**When user is receiver_manager or receiver_assistant:**

**Header stats** change to receiver-relevant metrics:
- Arriving Today
- Pending Receipt
- Completed Today

**Trip cards** (filtered to their distributors) show full detail:
- DO number, distributor, plant origin
- Transporter, vehicle plate, driver name/phone, trip code
- Volume (CBM), weight (KG), piece count, category
- Progress stepper with status timeline

**"Receive Delivery" action button**:
- Appears per DO once delivery reaches `arrival_destination` or later
- Opens a dialog with:
  - Status selection: Accepted / Partial / Rejected (radio)
  - Received quantity (text input)
  - Damaged quantity (shown for Partial/Rejected)
  - Missing quantity (shown for Partial/Rejected)
  - Reason (textarea, required for Partial/Rejected)
  - Photo upload (optional)
  - Submit button

**Receipt badge** on DOs with existing receipts:
- Green "Accepted"
- Yellow "Partial"
- Red "Rejected"

## Role Permissions

No new routes needed — receiver roles already have access to `/delivery-status`. The page behavior adapts based on role.

## Data Flow

1. Admin maps distributors → receiver orgs in `distributor_receivers`
2. Receiver user logs in, navigates to `/delivery-status`
3. API detects receiver role, filters DOs to their mapped distributors
4. Receiver sees incoming deliveries with full detail and progress
5. Once delivery arrives, receiver clicks "Receive Delivery"
6. Receiver records condition (accepted/partial/rejected with details)
7. Receipt is saved; delivery marked completed; badge shows on DO
