# Role-Based Frontend Access Control — Design

**Date:** 2026-02-23
**Status:** Approved

## Problem

All navigation items and pages are visible to every authenticated user. There is no role-based menu filtering or route protection beyond login. Users of any role can access any page via direct URL or sidebar navigation.

## Requirements

- Navigation sidebar hides items the user cannot access
- Menu groups (Pengiriman, Pesanan, Master Data) hide entirely if user has no access to any children
- Direct URL access to unauthorized pages shows a 403 page
- Central permission config shared between nav filtering and route guards

## Role-to-Page Permission Map

| Role | Allowed Pages |
|------|--------------|
| `admin` | Everything |
| `sender_manager` | `/dashboard`, `/pengiriman/*`, `/allocations`, `/confirmations`, `/delivery-status`, `/pod`, `/cost-claims`, `/broadcast-orders`, `/perencanaan`, `/operasional`, `/master/distributors`, `/master/plants`, `/master/products`, `/master/vehicle-types`, `/master/vehicles`, `/master/users` |
| `sender_assistant` | `/dashboard`, `/pengiriman/*`, `/allocations`, `/confirmations`, `/delivery-status`, `/pod`, `/cost-claims`, `/broadcast-orders`, `/operasional` |
| `transporter_manager` | `/dashboard`, `/confirmations`, `/delivery-status`, `/broadcast-orders`, `/cost-claims`, `/operasional`, `/master/vehicles` |
| `transporter_driver` | `/delivery-status` |
| `receiver_manager` | `/dashboard`, `/delivery-status`, `/pod` |
| `receiver_assistant` | `/delivery-status`, `/pod` |

## Architecture

### 1. Permission Map (`packages/shared/src/constants.ts`)

A `ROLE_PERMISSIONS` record mapping each role to an array of allowed route path patterns. A `hasAccess(role, path)` helper checks if a given path matches any allowed pattern for the role. Admin bypasses all checks.

### 2. Navigation Filtering (`apps/web/src/layouts/app-layout.tsx`)

Filter sidebar menu items using `hasAccess()`. Menu groups are hidden entirely if user has access to none of their child routes. Mobile bottom nav also filtered.

### 3. Route Guard (`apps/web/src/router.tsx`)

A `beforeLoad` guard on the authenticated route layout checks `hasAccess(user.role, pathname)`. If unauthorized, renders the 403 page.

### 4. 403 Page (`apps/web/src/pages/403.tsx`)

Minimal "Access Denied" page with message and "Go to Dashboard" button. Consistent with app styling.

## Files Changed

- `packages/shared/src/constants.ts` — add `ROLE_PERMISSIONS` map + `hasAccess()` helper
- `apps/web/src/layouts/app-layout.tsx` — filter nav items by role
- `apps/web/src/router.tsx` — add `beforeLoad` role guard on authenticated routes
- `apps/web/src/pages/403.tsx` — new 403 page

## Out of Scope

- Backend/API route authorization changes (already handled)
- Per-action permission checks within pages (existing component-level checks stay as-is)
