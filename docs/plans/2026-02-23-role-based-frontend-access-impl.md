# Role-Based Frontend Access Control — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Lock frontend views by user role — hide unauthorized nav items and show 403 on direct URL access.

**Architecture:** A central `ROLE_PERMISSIONS` map in shared constants defines which routes each role can access. The sidebar filters items using a `hasAccess()` helper. A `beforeLoad` guard on each route checks permissions and renders a 403 page for unauthorized access.

**Tech Stack:** TanStack Router, Zustand, TypeScript, shared constants package

---

### Task 1: Add ROLE_PERMISSIONS map and hasAccess() helper

**Files:**
- Modify: `packages/shared/src/constants.ts`

**Step 1: Add the permission map and helper at the end of constants.ts**

```typescript
// After the existing LOADING_EFFICIENCY_FACTOR line, add:

export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  [UserRole.ADMIN]: ['*'],
  [UserRole.SENDER_MANAGER]: [
    '/dashboard',
    '/pengiriman/darat',
    '/pengiriman/laut',
    '/pengiriman/udara',
    '/allocations',
    '/confirmations',
    '/delivery-status',
    '/pod',
    '/cost-claims',
    '/broadcast-orders',
    '/perencanaan',
    '/operasional',
    '/master/distributors',
    '/master/plants',
    '/master/products',
    '/master/vehicle-types',
    '/master/vehicles',
    '/master/users',
  ],
  [UserRole.SENDER_ASSISTANT]: [
    '/dashboard',
    '/pengiriman/darat',
    '/pengiriman/laut',
    '/pengiriman/udara',
    '/allocations',
    '/confirmations',
    '/delivery-status',
    '/pod',
    '/cost-claims',
    '/broadcast-orders',
    '/operasional',
  ],
  [UserRole.TRANSPORTER_MANAGER]: [
    '/dashboard',
    '/confirmations',
    '/delivery-status',
    '/broadcast-orders',
    '/cost-claims',
    '/operasional',
    '/master/vehicles',
  ],
  [UserRole.TRANSPORTER_DRIVER]: [
    '/delivery-status',
  ],
  [UserRole.RECEIVER_MANAGER]: [
    '/dashboard',
    '/delivery-status',
    '/pod',
  ],
  [UserRole.RECEIVER_ASSISTANT]: [
    '/delivery-status',
    '/pod',
  ],
};

export function hasAccess(role: UserRole | string, path: string): boolean {
  const permissions = ROLE_PERMISSIONS[role as UserRole];
  if (!permissions) return false;
  if (permissions.includes('*')) return true;
  return permissions.includes(path);
}
```

**Step 2: Verify the shared package builds**

Run: `cd packages/shared && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add packages/shared/src/constants.ts
git commit -m "feat: add ROLE_PERMISSIONS map and hasAccess helper"
```

---

### Task 2: Create the 403 Forbidden page

**Files:**
- Create: `apps/web/src/pages/forbidden.tsx`

**Step 1: Create the 403 page component**

```tsx
import { Link } from '@tanstack/react-router';
import { ShieldX } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ForbiddenPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <ShieldX className="h-16 w-16 text-red-400 mb-4" />
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
      <p className="text-gray-500 mb-6 max-w-md">
        You don't have permission to access this page. Contact your administrator if you believe this is an error.
      </p>
      <Button asChild>
        <Link to="/dashboard">Go to Dashboard</Link>
      </Button>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/pages/forbidden.tsx
git commit -m "feat: add 403 Forbidden page"
```

---

### Task 3: Add role-based route guards to router.tsx

**Files:**
- Modify: `apps/web/src/router.tsx`

**Step 1: Import hasAccess and ForbiddenPage**

Add to the imports at the top of `router.tsx`:

```typescript
import { hasAccess } from '@frisianflag/shared/constants';
import { ForbiddenPage } from '@/pages/forbidden';
```

**Step 2: Add a beforeLoad guard to each protected route**

For every route under `authenticatedRoute`, add a `beforeLoad` that checks role permission. The pattern for each route is:

```typescript
const dashboardRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/dashboard',
  component: DashboardPage,
  beforeLoad: () => {
    const { user } = useAuthStore.getState();
    if (!user || !hasAccess(user.role, '/dashboard')) {
      throw redirect({ to: '/delivery-status' });
    }
  },
});
```

**Important:** For roles with very limited access (e.g. `transporter_driver` only has `/delivery-status`), we can't redirect to `/dashboard` since they may not have access. Use a special fallback: if the user doesn't have access to `/dashboard`, redirect to their first allowed route instead. To keep it simple, each route guard that fails throws a redirect to `/dashboard`, and the dashboard route itself shows ForbiddenPage if the user has no dashboard access.

**Revised approach — use component swap instead of redirect loops:**

For each route, add `beforeLoad` that checks access. If unauthorized, set a context flag and render ForbiddenPage instead of the page component. TanStack Router supports this via `beforeLoad` throwing redirect. But to avoid redirect loops, we'll add a catch-all: if a user can't access `/dashboard`, redirect them to their first allowed route.

**Simplest approach: Add beforeLoad per route, redirect to a known-safe `/forbidden` route.**

Add a `/forbidden` route:

```typescript
const forbiddenRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/forbidden',
  component: ForbiddenPage,
});
```

Then for each protected route, add:

```typescript
beforeLoad: () => {
  const { user } = useAuthStore.getState();
  if (!user || !hasAccess(user.role, '/the-route-path')) {
    throw redirect({ to: '/forbidden' });
  }
},
```

Add `forbiddenRoute` to the route tree.

Apply this `beforeLoad` to ALL routes under `authenticatedRoute`:
- `/dashboard` → checks `/dashboard`
- `/master/organizations` → checks `/master/organizations`
- `/master/users` → checks `/master/users`
- `/master/vehicles` → checks `/master/vehicles`
- `/master/distributors` → checks `/master/distributors`
- `/master/plants` → checks `/master/plants`
- `/master/products` → checks `/master/products`
- `/master/vehicle-types` → checks `/master/vehicle-types`
- `/allocations` → checks `/allocations`
- `/confirmations` → checks `/confirmations`
- `/delivery-status` → checks `/delivery-status`
- `/pod` → checks `/pod`
- `/cost-claims` → checks `/cost-claims`
- `/pengiriman/darat` → checks `/pengiriman/darat`
- `/pengiriman/laut` → checks `/pengiriman/laut`
- `/pengiriman/udara` → checks `/pengiriman/udara`
- `/perencanaan` → checks `/perencanaan`
- `/broadcast-orders` → checks `/broadcast-orders`
- `/operasional` → checks `/operasional`

**Step 3: Update the index route redirect**

The index route (`/`) currently redirects to `/dashboard`. Update it to redirect to the user's first allowed route if they don't have dashboard access:

```typescript
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (!isAuthenticated) {
      throw redirect({ to: '/login' });
    }
    if (user && hasAccess(user.role, '/dashboard')) {
      throw redirect({ to: '/dashboard' });
    }
    // Redirect to first allowed route
    const { ROLE_PERMISSIONS } = require('@frisianflag/shared/constants');
    const permissions = ROLE_PERMISSIONS[user?.role as string] || [];
    const firstRoute = permissions[0] || '/dashboard';
    throw redirect({ to: firstRoute });
  },
});
```

Actually, simpler — import `ROLE_PERMISSIONS` at the top and use it directly:

```typescript
import { hasAccess, ROLE_PERMISSIONS } from '@frisianflag/shared/constants';

// Then in index route:
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (!isAuthenticated) throw redirect({ to: '/login' });
    const permissions = ROLE_PERMISSIONS[user?.role as UserRole] || [];
    const firstRoute = permissions.includes('*') ? '/dashboard' : (permissions[0] || '/forbidden');
    throw redirect({ to: firstRoute });
  },
});
```

**Step 4: Verify the app compiles**

Run: `cd apps/web && npx tsc --noEmit`
Expected: No errors

**Step 5: Commit**

```bash
git add apps/web/src/router.tsx apps/web/src/pages/forbidden.tsx
git commit -m "feat: add role-based route guards with 403 page"
```

---

### Task 4: Filter sidebar navigation by role

**Files:**
- Modify: `apps/web/src/layouts/app-layout.tsx`

**Step 1: Import hasAccess**

```typescript
import { hasAccess } from '@frisianflag/shared/constants';
```

**Step 2: Add nav filtering logic in AppLayout**

Inside `AppLayout`, after getting the user from auth store, filter the navigation:

```typescript
const filteredNavigation = navigation
  .map((item) => {
    if (item.href) {
      // Top-level item with direct href — check access
      return hasAccess(user?.role || '', item.href) ? item : null;
    }
    if (item.children) {
      // Group — filter children, hide group if no children remain
      const allowedChildren = item.children.filter((child) =>
        hasAccess(user?.role || '', child.href)
      );
      return allowedChildren.length > 0
        ? { ...item, children: allowedChildren }
        : null;
    }
    return item;
  })
  .filter(Boolean) as NavItem[];
```

**Step 3: Use filteredNavigation in the sidebar render**

Replace `navigation.map(...)` with `filteredNavigation.map(...)` in the sidebar `<nav>`.

Change line 265:
```tsx
// Before:
navigation.map((item) => <SidebarItem key={item.label} item={item} />)

// After:
filteredNavigation.map((item) => <SidebarItem key={item.label} item={item} />)
```

**Step 4: Filter mobile bottom nav**

Similarly, filter the mobile nav items. In `MobileBottomNav`, get the user and filter:

```typescript
function MobileBottomNav() {
  const location = useLocation();
  const { user } = useAuthStore();

  const filteredMobileNav = mobileNavItems.filter((item) =>
    hasAccess(user?.role || '', item.href)
  );

  return (
    <nav className="flex h-16 items-center justify-around border-t bg-white">
      {filteredMobileNav.map((item) => {
        // ... existing render logic unchanged
      })}
    </nav>
  );
}
```

**Step 5: Verify the app compiles**

Run: `cd apps/web && npx tsc --noEmit`
Expected: No errors

**Step 6: Commit**

```bash
git add apps/web/src/layouts/app-layout.tsx
git commit -m "feat: filter sidebar and mobile nav by user role"
```

---

### Task 5: Manual testing

**Step 1: Test as admin**

Login as admin@ffi.co.id — should see all nav items, access all pages.

**Step 2: Test as transporter_driver**

Login as transporterDriver@maersk.co.id — should ONLY see Delivery Status in nav. Navigating to `/dashboard` directly should show 403 page.

**Step 3: Test as receiver_assistant**

Login as assistant@distjkt.co.id — should see Delivery Status and Submit Document only.

**Step 4: Test as sender_assistant**

Login as assistant@ffi.co.id — should see Dashboard, Pengiriman, Pesanan, Operasional but NOT Master Data or Perencanaan.

**Step 5: Test as transporter_manager**

Login as manager@maersk.co.id — should see Dashboard, Confirmations, Delivery Status, Broadcast Orders, Cost Claims, Operasional, and only Vehicles under Master Data.

**Step 6: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: address role-based access issues from testing"
```
