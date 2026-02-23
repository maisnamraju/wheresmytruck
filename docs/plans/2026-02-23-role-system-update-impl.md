# Role System Update Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the 5-role system with a 7-role, 3-party model (sender/transporter/receiver).

**Architecture:** Update constants and schemas in the shared package first, then update DB schema comments and seed data, then update all API route role checks, then update frontend role checks, and finally update tests. A SQL migration renames existing role/org-type values for any existing data.

**Tech Stack:** TypeScript, Drizzle ORM (PostgreSQL), Elysia (API), React (frontend), Zod (validation), Bun (runtime/test)

---

### Task 1: Update shared constants and role helper groups

**Files:**
- Modify: `packages/shared/src/constants.ts`

**Step 1: Update UserRole constant**

Replace lines 1-8:

```typescript
export const UserRole = {
  ADMIN: 'admin',
  SENDER_MANAGER: 'sender_manager',
  SENDER_ASSISTANT: 'sender_assistant',
  TRANSPORTER_MANAGER: 'transporter_manager',
  TRANSPORTER_DRIVER: 'transporter_driver',
  RECEIVER_MANAGER: 'receiver_manager',
  RECEIVER_ASSISTANT: 'receiver_assistant',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];
```

**Step 2: Update OrganizationType constant**

Replace lines 10-14:

```typescript
export const OrganizationType = {
  SENDER: 'sender',
  TRANSPORTER: 'transporter',
  RECEIVER: 'receiver',
} as const;
export type OrganizationType = (typeof OrganizationType)[keyof typeof OrganizationType];
```

**Step 3: Add role helper groups after UserRole type**

Add after the UserRole type line:

```typescript
export const SENDER_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.SENDER_MANAGER, UserRole.SENDER_ASSISTANT];
export const SENDER_ADMIN_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.SENDER_MANAGER];
export const TRANSPORTER_ROLES: UserRole[] = [UserRole.TRANSPORTER_MANAGER, UserRole.TRANSPORTER_DRIVER];
export const RECEIVER_ROLES: UserRole[] = [UserRole.RECEIVER_MANAGER, UserRole.RECEIVER_ASSISTANT];
export const ORG_SCOPED_ROLES: UserRole[] = [...TRANSPORTER_ROLES, ...RECEIVER_ROLES];
```

**Step 4: Commit**

```bash
git add packages/shared/src/constants.ts
git commit -m "feat: update UserRole and OrganizationType constants to 7-role 3-party model"
```

---

### Task 2: Update shared validation schemas

**Files:**
- Modify: `packages/shared/src/schemas/auth.ts`
- Modify: `packages/shared/src/schemas/user.ts`

**Step 1: Update auth.ts registerSchema**

Replace the role enum (lines 11-17) with:

```typescript
  role: z.enum([
    UserRole.ADMIN,
    UserRole.SENDER_MANAGER,
    UserRole.SENDER_ASSISTANT,
    UserRole.TRANSPORTER_MANAGER,
    UserRole.TRANSPORTER_DRIVER,
    UserRole.RECEIVER_MANAGER,
    UserRole.RECEIVER_ASSISTANT,
  ]),
```

**Step 2: Update user.ts createUserSchema**

Replace the role enum (lines 8-14) with:

```typescript
  role: z.enum([
    UserRole.ADMIN,
    UserRole.SENDER_MANAGER,
    UserRole.SENDER_ASSISTANT,
    UserRole.TRANSPORTER_MANAGER,
    UserRole.TRANSPORTER_DRIVER,
    UserRole.RECEIVER_MANAGER,
    UserRole.RECEIVER_ASSISTANT,
  ]),
```

**Step 3: Commit**

```bash
git add packages/shared/src/schemas/auth.ts packages/shared/src/schemas/user.ts
git commit -m "feat: update Zod schemas with new role enum values"
```

---

### Task 3: Update DB schema comments and seed data

**Files:**
- Modify: `packages/db/src/schema/users.ts` (line 11 comment)
- Modify: `packages/db/src/schema/organizations.ts` (line 8 comment)
- Modify: `packages/db/src/seed.ts`

**Step 1: Update users.ts comment**

Change line 11 from:
```typescript
    role: varchar('role', { length: 50 }).notNull(), // 'ffi_admin' | 'ffi_planner' | 'vendor_planner' | 'driver' | 'krani'
```
To:
```typescript
    role: varchar('role', { length: 50 }).notNull(), // 'admin' | 'sender_manager' | 'sender_assistant' | 'transporter_manager' | 'transporter_driver' | 'receiver_manager' | 'receiver_assistant'
```

**Step 2: Update organizations.ts comment**

Change line 8 from:
```typescript
    type: varchar('type', { length: 50 }).notNull(), // 'shipper' | 'transporter'
```
To:
```typescript
    type: varchar('type', { length: 50 }).notNull(), // 'sender' | 'transporter' | 'receiver'
```

**Step 3: Update seed.ts organizations**

Replace the organizations insert (lines 48-64) — change `'shipper'` to `'sender'` and add a receiver org:

```typescript
  const [ffi, maersk, distJktOrg] = await db
    .insert(organizations)
    .values([
      {
        name: 'Frisian Flag Indonesia',
        type: 'sender',
        code: 'FFI',
        isActive: true,
      },
      {
        name: 'PT Maersk Indonesia',
        type: 'transporter',
        code: 'MAERSK',
        isActive: true,
      },
      {
        name: 'PT Distribusi Jakarta Utama',
        type: 'receiver',
        code: 'DIST-JKT',
        isActive: true,
      },
    ])
    .returning();
```

**Step 4: Update seed.ts users**

Replace the users insert (lines 71-107) with new roles and add receiver users:

```typescript
  const [adminUser, , transporterManager, transporterDriver, , ] = await db
    .insert(users)
    .values([
      {
        email: 'admin@ffi.co.id',
        passwordHash,
        name: 'Admin FFI',
        role: 'admin',
        organizationId: ffi.id,
        phone: '+6281234567890',
      },
      {
        email: 'manager@ffi.co.id',
        passwordHash,
        name: 'Sender Manager FFI',
        role: 'sender_manager',
        organizationId: ffi.id,
        phone: '+6281234567891',
      },
      {
        email: 'manager@maersk.co.id',
        passwordHash,
        name: 'Transporter Manager Maersk',
        role: 'transporter_manager',
        organizationId: maersk.id,
        phone: '+6281234567892',
      },
      {
        email: 'driver1@maersk.co.id',
        passwordHash,
        name: 'Budi Santoso',
        role: 'transporter_driver',
        organizationId: maersk.id,
        phone: '+6281234567893',
      },
      {
        email: 'warehouse@distjkt.co.id',
        passwordHash,
        name: 'Warehouse Manager Jakarta',
        role: 'receiver_manager',
        organizationId: distJktOrg.id,
        phone: '+6281234567894',
      },
      {
        email: 'assistant@distjkt.co.id',
        passwordHash,
        name: 'Warehouse Assistant Jakarta',
        role: 'receiver_assistant',
        organizationId: distJktOrg.id,
        phone: '+6281234567895',
      },
    ])
    .returning();
```

**Step 5: Update remaining seed references**

Replace all `vendorPlanner` references with `transporterManager` and `driver1` references with `transporterDriver` throughout the seed file (confirmations, trips, delivery statuses, POD, cost claims sections).

**Step 6: Commit**

```bash
git add packages/db/src/schema/users.ts packages/db/src/schema/organizations.ts packages/db/src/seed.ts
git commit -m "feat: update DB schema comments and seed data for new roles"
```

---

### Task 4: Create SQL data migration

**Files:**
- Create: `packages/db/src/migrations/0007_role_system_update.sql`

**Step 1: Write migration SQL**

```sql
-- Migrate user roles
UPDATE users SET role = 'admin' WHERE role = 'ffi_admin';
UPDATE users SET role = 'sender_manager' WHERE role = 'ffi_planner';
UPDATE users SET role = 'transporter_manager' WHERE role = 'vendor_planner';
UPDATE users SET role = 'transporter_driver' WHERE role = 'driver';
DELETE FROM users WHERE role = 'krani';

-- Migrate organization types
UPDATE organizations SET type = 'sender' WHERE type = 'shipper';
```

**Step 2: Update the migration journal**

Add an entry for the new migration in `packages/db/src/migrations/meta/_journal.json`.

**Step 3: Commit**

```bash
git add packages/db/src/migrations/
git commit -m "feat: add SQL migration for role and org type rename"
```

---

### Task 5: Update API routes — admin-only routes

**Files:**
- Modify: `apps/api/src/routes/users.ts`
- Modify: `apps/api/src/routes/organizations.ts`
- Modify: `apps/api/src/routes/vehicle-types.ts`
- Modify: `apps/api/src/routes/products.ts`

Import `UserRole, SENDER_ADMIN_ROLES, ORG_SCOPED_ROLES` from `@frisianflag/shared` in each file.

**users.ts changes:**
- Line 36: Replace `currentUser.role === 'vendor_planner' || currentUser.role === 'driver' || currentUser.role === 'krani'` with `ORG_SCOPED_ROLES.includes(currentUser.role as UserRole)`
- Line 122: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`
- Lines 128-132: Replace role literals with new values: `t.Literal('admin'), t.Literal('sender_manager'), t.Literal('sender_assistant'), t.Literal('transporter_manager'), t.Literal('transporter_driver'), t.Literal('receiver_manager'), t.Literal('receiver_assistant')`
- Line 170: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`
- Lines 178-182: Same role literal replacement as above
- Line 211: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`

**organizations.ts changes:**
- Line 96: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`
- Line 127: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`

**vehicle-types.ts changes:**
- Line 114: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`
- Line 153: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`

**products.ts changes:**
- Line 125: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`
- Line 168: Replace `role: ['ffi_admin']` with `role: [UserRole.ADMIN]`

**Commit:**

```bash
git add apps/api/src/routes/users.ts apps/api/src/routes/organizations.ts apps/api/src/routes/vehicle-types.ts apps/api/src/routes/products.ts
git commit -m "feat: update admin-only API routes with new role constants"
```

---

### Task 6: Update API routes — sender admin routes

**Files:**
- Modify: `apps/api/src/routes/plants.ts`
- Modify: `apps/api/src/routes/distributors.ts`
- Modify: `apps/api/src/routes/cost-claims.ts`

Import `UserRole, SENDER_ADMIN_ROLES, TRANSPORTER_ROLES, ORG_SCOPED_ROLES` from `@frisianflag/shared`.

**plants.ts changes:**
- Line 101: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ADMIN_ROLES]`
- Line 134: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ADMIN_ROLES]`

**distributors.ts changes:**
- Line 104: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ADMIN_ROLES]`
- Line 138: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ADMIN_ROLES]`

**cost-claims.ts changes:**
- Lines 28-29: Replace `['vendor_planner', 'driver', 'krani'].includes(user.role)` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`
- Line 128: Replace `role: ['vendor_planner']` with `role: [UserRole.TRANSPORTER_MANAGER]`
- Lines 144-146: Replace `['vendor_planner', 'driver', 'krani'].includes(user.role)` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`
- Line 244: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ADMIN_ROLES]`
- Line 283: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ADMIN_ROLES]`

**Commit:**

```bash
git add apps/api/src/routes/plants.ts apps/api/src/routes/distributors.ts apps/api/src/routes/cost-claims.ts
git commit -m "feat: update sender-admin API routes with new role constants"
```

---

### Task 7: Update API routes — sender roles (all 3)

**Files:**
- Modify: `apps/api/src/routes/allocations.ts`
- Modify: `apps/api/src/routes/consignment.ts`
- Modify: `apps/api/src/routes/perencanaan.ts`

Import `UserRole, SENDER_ROLES, ORG_SCOPED_ROLES` from `@frisianflag/shared`.

**allocations.ts changes:**
- Line 38: Replace `user.role === 'vendor_planner'` with `TRANSPORTER_ROLES.includes(user.role as UserRole)` — but only transporter_manager should see allocations, so use `user.role === UserRole.TRANSPORTER_MANAGER`
- Line 165: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`
- Line 187: Same as line 38

**consignment.ts changes:**
- Line 78: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`
- Line 180: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`
- Line 221: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`
- Line 259: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`
- Line 310: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`
- Line 438: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`

**perencanaan.ts changes:**
- Line 110: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`
- Line 184: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`

**Commit:**

```bash
git add apps/api/src/routes/allocations.ts apps/api/src/routes/consignment.ts apps/api/src/routes/perencanaan.ts
git commit -m "feat: update sender-level API routes with new role constants"
```

---

### Task 8: Update API routes — transporter and mixed routes

**Files:**
- Modify: `apps/api/src/routes/broadcast-orders.ts`
- Modify: `apps/api/src/routes/confirmations.ts`
- Modify: `apps/api/src/routes/vehicles.ts`
- Modify: `apps/api/src/routes/pod.ts`
- Modify: `apps/api/src/routes/delivery-statuses.ts`
- Modify: `apps/api/src/routes/tracking.ts`
- Modify: `apps/api/src/routes/dashboard.ts`
- Modify: `apps/api/src/routes/operasional.ts`

Import `UserRole, SENDER_ROLES, SENDER_ADMIN_ROLES, TRANSPORTER_ROLES, ORG_SCOPED_ROLES` from `@frisianflag/shared`.

**broadcast-orders.ts changes:**
- Line 47: Replace `user.role === 'vendor_planner'` with `user.role === UserRole.TRANSPORTER_MANAGER`
- Line 215: Replace `role: ['vendor_planner']` with `role: [UserRole.TRANSPORTER_MANAGER]`
- Line 337: Replace `role: ['vendor_planner']` with `role: [UserRole.TRANSPORTER_MANAGER]`
- Line 387: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES]`

**confirmations.ts changes:**
- Line 33: Replace `user.role === 'vendor_planner'` with `user.role === UserRole.TRANSPORTER_MANAGER`
- Line 197: Replace `role: ['vendor_planner']` with `role: [UserRole.TRANSPORTER_MANAGER]`
- Line 267: Replace `role: ['vendor_planner']` with `role: [UserRole.TRANSPORTER_MANAGER]`
- Line 285: Replace `user.role === 'vendor_planner'` with `user.role === UserRole.TRANSPORTER_MANAGER`

**vehicles.ts changes:**
- Lines 31-32: Replace `user.role === 'vendor_planner' || user.role === 'driver'` with `TRANSPORTER_ROLES.includes(user.role as UserRole)`
- Line 94: Replace `user.role === 'vendor_planner'` with `user.role === UserRole.TRANSPORTER_MANAGER`
- Line 125: Replace `role: ['ffi_admin', 'vendor_planner']` with `role: [UserRole.ADMIN, UserRole.TRANSPORTER_MANAGER]`
- Line 158: Replace `role: ['ffi_admin', 'vendor_planner']` with `role: [UserRole.ADMIN, UserRole.TRANSPORTER_MANAGER]`

**pod.ts changes:**
- Lines 29-30: Replace `['vendor_planner', 'driver', 'krani'].includes(user.role)` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`
- Line 115: Replace `role: ['vendor_planner', 'driver', 'krani']` with `role: [UserRole.TRANSPORTER_MANAGER, UserRole.TRANSPORTER_DRIVER]`
- Lines 132-134: Replace `['vendor_planner', 'driver', 'krani'].includes(user.role)` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`
- Line 216: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES, UserRole.RECEIVER_MANAGER]`
- Line 252: Replace `role: ['ffi_admin', 'ffi_planner']` with `role: [...SENDER_ROLES, UserRole.RECEIVER_MANAGER]`

**delivery-statuses.ts changes:**
- Line 53: Replace `user.role === 'vendor_planner'` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)` (so receiver roles also get org-scoped data)
- Lines 245-248: Replace `user.role === 'vendor_planner'` with `TRANSPORTER_ROLES.includes(user.role as UserRole)`

**tracking.ts changes:**
- Line 40: Replace `user.role === 'vendor_planner'` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`
- Line 199: Replace `user.role === 'vendor_planner'` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`

**dashboard.ts changes:**
- Line 16: Replace `user.role === 'vendor_planner'` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`

**operasional.ts changes:**
- Lines 33-34: Replace `user.role === 'vendor_planner' || user.role === 'driver'` with `ORG_SCOPED_ROLES.includes(user.role as UserRole)`

**Commit:**

```bash
git add apps/api/src/routes/broadcast-orders.ts apps/api/src/routes/confirmations.ts apps/api/src/routes/vehicles.ts apps/api/src/routes/pod.ts apps/api/src/routes/delivery-statuses.ts apps/api/src/routes/tracking.ts apps/api/src/routes/dashboard.ts apps/api/src/routes/operasional.ts
git commit -m "feat: update transporter and mixed API routes with new role constants"
```

---

### Task 9: Update frontend role checks

**Files:**
- Modify: `apps/web/src/pages/allocations.tsx`
- Modify: `apps/web/src/pages/pod.tsx`
- Modify: `apps/web/src/pages/broadcast-orders.tsx`
- Modify: `apps/web/src/pages/cost-claims.tsx`
- Modify: `apps/web/src/pages/master/users.tsx`

**allocations.tsx changes:**
- Line 142: Replace `user?.role === 'ffi_admin' || user?.role === 'ffi_planner'` with `user?.role === 'admin' || user?.role === 'sender_manager' || user?.role === 'sender_assistant'`

**pod.tsx changes:**
- Line 250: Replace `user?.role === 'ffi_admin' || user?.role === 'ffi_planner'` with `user?.role === 'admin' || user?.role === 'sender_manager' || user?.role === 'sender_assistant' || user?.role === 'receiver_manager'`

**broadcast-orders.tsx changes:**
- Line 262: Replace `user?.role === 'vendor_planner'` with `user?.role === 'transporter_manager'`
- Line 274: Replace `user?.role === 'vendor_planner'` with `user?.role === 'transporter_manager'`
- Line 289: Replace `['ffi_admin', 'ffi_planner'].includes(user.role)` with `['admin', 'sender_manager', 'sender_assistant'].includes(user.role)`

**cost-claims.tsx changes:**
- Line 239: Replace `user?.role === 'ffi_admin' || user?.role === 'admin'` with `user?.role === 'admin' || user?.role === 'sender_manager'`

**master/users.tsx changes:**
- Lines 154-158: Replace the 5 SelectItems with 7 new ones:
```tsx
<SelectItem value="admin">Admin</SelectItem>
<SelectItem value="sender_manager">Sender Manager</SelectItem>
<SelectItem value="sender_assistant">Sender Assistant</SelectItem>
<SelectItem value="transporter_manager">Transporter Manager</SelectItem>
<SelectItem value="transporter_driver">Transporter Driver</SelectItem>
<SelectItem value="receiver_manager">Receiver Manager</SelectItem>
<SelectItem value="receiver_assistant">Receiver Assistant</SelectItem>
```

**Commit:**

```bash
git add apps/web/src/pages/allocations.tsx apps/web/src/pages/pod.tsx apps/web/src/pages/broadcast-orders.tsx apps/web/src/pages/cost-claims.tsx apps/web/src/pages/master/users.tsx
git commit -m "feat: update frontend role checks and user form for new roles"
```

---

### Task 10: Update tests

**Files:**
- Modify: `apps/api/src/__tests__/api.test.ts`

**Step 1: Update test variable names and login references**

- Rename `plannerFfiToken` → `senderManagerToken`
- Rename `vendorPlannerToken` → `transporterManagerToken`
- Rename `driverToken` → `transporterDriverToken`
- Login emails may change with new seed data — update to match seed:
  - `admin@ffi.co.id` (unchanged)
  - `planner@ffi.co.id` → `manager@ffi.co.id`
  - `planner@maersk.co.id` → `manager@maersk.co.id`
  - `driver1@maersk.co.id` (unchanged)

**Step 2: Update role assertions**

- `expect(body.user.role).toBe('ffi_admin')` → `expect(body.user.role).toBe('admin')`
- `expect(body.role).toBe('ffi_admin')` → `expect(body.role).toBe('admin')`
- `expect(body.role).toBe('driver')` → `expect(body.role).toBe('transporter_driver')`
- All test descriptions mentioning old role names (e.g., "as vendor_planner returns 403") → update to new names

**Step 3: Update role values in request bodies**

- All `role: 'driver'` in test request bodies → `role: 'transporter_driver'`
- All `role: 'ffi_admin'` in test request bodies → `role: 'admin'`

**Step 4: Run tests**

```bash
cd /Users/rajusingh/personal/frisianflag && bun test
```

Expected: All tests pass with new role values.

**Step 5: Commit**

```bash
git add apps/api/src/__tests__/api.test.ts
git commit -m "test: update API tests for new role system"
```

---

### Task 11: Verify build and final check

**Step 1: Run TypeScript type check**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run --filter '*' typecheck
```

Or if no typecheck script exists:

```bash
npx tsc --noEmit -p apps/api/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
```

**Step 2: Grep for any remaining old role references**

```bash
grep -r "ffi_admin\|ffi_planner\|vendor_planner\|'krani'" --include="*.ts" --include="*.tsx" packages/ apps/ | grep -v node_modules | grep -v migrations/00
```

Expected: No results (all old role strings replaced).

**Step 3: Grep for old org type**

```bash
grep -r "'shipper'" --include="*.ts" --include="*.tsx" packages/ apps/ | grep -v node_modules | grep -v migrations/00
```

Expected: No results.

**Step 4: Final commit if any stragglers found**

Fix any remaining references and commit.
