# Role System Update Design

**Date:** 2026-02-23
**Status:** Draft

## Overview

Replace the current 5-role system (`ffi_admin`, `ffi_planner`, `vendor_planner`, `driver`, `krani`) with a 7-role, 3-party model: **sender**, **transporter**, and **receiver**.

## New Roles

| # | Constant Key | DB Value | Display Name | Org Type | Org-Scoped? |
|---|---|---|---|---|---|
| 1 | `ADMIN` | `admin` | Admin | `sender` | No |
| 2 | `SENDER_MANAGER` | `sender_manager` | Sender Manager | `sender` | No |
| 3 | `SENDER_ASSISTANT` | `sender_assistant` | Sender Assistant | `sender` | No |
| 4 | `TRANSPORTER_MANAGER` | `transporter_manager` | Transporter Manager | `transporter` | Yes |
| 5 | `TRANSPORTER_DRIVER` | `transporter_driver` | Transporter Driver | `transporter` | Yes |
| 6 | `RECEIVER_MANAGER` | `receiver_manager` | Receiver Manager | `receiver` | Yes |
| 7 | `RECEIVER_ASSISTANT` | `receiver_assistant` | Receiver Assistant | `receiver` | Yes |

## Organization Types

```typescript
export const OrganizationType = {
  SENDER: 'sender',         // was 'shipper' (e.g., FFI)
  TRANSPORTER: 'transporter', // unchanged (e.g., Maersk)
  RECEIVER: 'receiver',     // NEW (e.g., distribution centers)
} as const;
```

## Role Migration (Old → New)

| Old Role | New Role |
|---|---|
| `ffi_admin` | `admin` |
| `ffi_planner` | `sender_manager` |
| `vendor_planner` | `transporter_manager` |
| `driver` | `transporter_driver` |
| `krani` | _(removed)_ |

## Permission Matrix

| Permission | `admin` | `sender_manager` | `sender_assistant` | `transporter_manager` | `transporter_driver` | `receiver_manager` | `receiver_assistant` |
|---|---|---|---|---|---|---|---|
| Manage users | Yes | - | - | - | - | - | - |
| Manage master data (orgs, plants, distributors, products, vehicle types) | Yes | Yes | - | - | - | - | - |
| Approve/reject cost claims | Yes | Yes | - | - | - | - | - |
| Allocations (import/manage) | Yes | Yes | Yes | - | - | - | - |
| Consignment plans (create/edit/broadcast) | Yes | Yes | Yes | - | - | - | - |
| Broadcast order reassignment | Yes | Yes | Yes | - | - | - | - |
| Verify/reject PODs | Yes | Yes | Yes | - | - | Yes | - |
| View all data (system-wide) | Yes | Yes | Yes | - | - | - | - |
| Claim/confirm broadcast orders | - | - | - | Yes | - | - | - |
| Submit cost claims | - | - | - | Yes | - | - | - |
| Manage vehicles | Yes | - | - | Yes | - | - | - |
| Submit confirmations | - | - | - | Yes | - | - | - |
| Submit POD | - | - | - | Yes | Yes | - | - |
| Update delivery statuses | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| View own org data only | - | - | - | Yes | Yes | Yes | Yes |

## Helper Groups (for route definitions)

To simplify route-level role checks, define helper arrays:

```typescript
// All sender-side roles
const SENDER_ROLES = ['admin', 'sender_manager', 'sender_assistant'];

// Sender roles with management privileges
const SENDER_ADMIN_ROLES = ['admin', 'sender_manager'];

// Transporter-side roles
const TRANSPORTER_ROLES = ['transporter_manager', 'transporter_driver'];

// Receiver-side roles
const RECEIVER_ROLES = ['receiver_manager', 'receiver_assistant'];

// All org-scoped roles (for data filtering)
const ORG_SCOPED_ROLES = [...TRANSPORTER_ROLES, ...RECEIVER_ROLES];
```

## API Route Permission Mapping

### Routes restricted to `admin` only:
- POST/PATCH/DELETE `/users`
- POST/PATCH `/vehicle-types`
- POST/PATCH `/products`

### Routes for `SENDER_ADMIN_ROLES` (`admin` + `sender_manager`):
- POST/PATCH `/organizations`
- POST/PATCH `/plants`
- POST/PATCH `/distributors`
- PATCH `/cost-claims/:id/approve`
- PATCH `/cost-claims/:id/reject`

### Routes for `SENDER_ROLES` (`admin` + `sender_manager` + `sender_assistant`):
- POST `/allocations/import`
- POST/GET/PATCH/DELETE `/consignment/*`
- POST `/broadcast-orders/:id/reassign`
- PATCH `/pod/:id/verify`
- PATCH `/pod/:id/reject`

### Routes for `transporter_manager`:
- POST `/broadcast-orders/:id/claim`
- POST `/broadcast-orders/:id/confirm`
- POST `/confirmations`
- PATCH `/confirmations/:id`
- POST `/cost-claims`

### Routes for transporter roles:
- POST `/pod` — `transporter_manager`, `transporter_driver`
- POST/PATCH `/vehicles` — `admin`, `transporter_manager`

### Routes for receiver roles:
- PATCH `/pod/:id/verify` — `receiver_manager` (in addition to sender roles)

### Data filtering (GET endpoints):
- `TRANSPORTER_ROLES`: filter by `user.organizationId` on transporter org
- `RECEIVER_ROLES`: filter by `user.organizationId` on receiver org
- `SENDER_ROLES`: no org filter (see all data)

## Files to Change

### Shared package (3 files):
- `packages/shared/src/constants.ts` — UserRole + OrganizationType + helper groups
- `packages/shared/src/schemas/auth.ts` — role enum in registerSchema
- `packages/shared/src/schemas/user.ts` — role enum in createUserSchema

### Database (3+ files):
- `packages/db/src/schema/users.ts` — role comment update
- `packages/db/src/schema/organizations.ts` — type comment update
- `packages/db/src/seed.ts` — new seed data with receiver org + new roles
- New migration SQL for existing data (UPDATE roles, UPDATE org types, add receiver org type)

### API routes (17 files):
- `apps/api/src/routes/users.ts`
- `apps/api/src/routes/organizations.ts`
- `apps/api/src/routes/allocations.ts`
- `apps/api/src/routes/broadcast-orders.ts`
- `apps/api/src/routes/confirmations.ts`
- `apps/api/src/routes/consignment.ts`
- `apps/api/src/routes/cost-claims.ts`
- `apps/api/src/routes/delivery-statuses.ts`
- `apps/api/src/routes/pod.ts`
- `apps/api/src/routes/tracking.ts`
- `apps/api/src/routes/vehicles.ts`
- `apps/api/src/routes/vehicle-types.ts`
- `apps/api/src/routes/plants.ts`
- `apps/api/src/routes/distributors.ts`
- `apps/api/src/routes/products.ts`
- `apps/api/src/routes/dashboard.ts`
- `apps/api/src/routes/operasional.ts`
- `apps/api/src/routes/perencanaan.ts`

### Frontend (5 files):
- `apps/web/src/pages/allocations.tsx`
- `apps/web/src/pages/pod.tsx`
- `apps/web/src/pages/broadcast-orders.tsx`
- `apps/web/src/pages/cost-claims.tsx`
- `apps/web/src/pages/master/users.tsx`
