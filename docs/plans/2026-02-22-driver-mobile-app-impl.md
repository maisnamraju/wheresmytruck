# Driver Mobile App (PWA) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a mobile-optimized React PWA (`apps/driver`) for delivery drivers with dashboard, trip management, 9-stage delivery status updates, POD submission, and real-time GPS tracking.

**Architecture:** New `apps/driver` Vite app in the monorepo sharing `packages/shared` types and Zod schemas. Communicates with existing `apps/api` backend. Adds GPS location endpoints to the API and a `location_logs` DB table.

**Tech Stack:** React 18, Vite, TanStack Router, TanStack Query, Zustand, React Hook Form + Zod, shadcn/ui + Tailwind CSS, Lucide icons

---

## Task 1: Scaffold `apps/driver` with Vite + Tailwind

**Files:**
- Create: `apps/driver/package.json`
- Create: `apps/driver/vite.config.ts`
- Create: `apps/driver/tsconfig.json`
- Create: `apps/driver/tailwind.config.ts`
- Create: `apps/driver/postcss.config.js`
- Create: `apps/driver/index.html`
- Create: `apps/driver/src/main.tsx`
- Create: `apps/driver/src/index.css`
- Create: `apps/driver/src/lib/utils.ts`
- Create: `apps/driver/src/lib/api.ts`
- Create: `apps/driver/src/vite-env.d.ts`
- Modify: `package.json` (root — add `dev:driver` script)
- Modify: `apps/api/src/index.ts` (add driver origin to CORS)

**Step 1: Create `apps/driver/package.json`**

```json
{
  "name": "driver",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "@tanstack/react-router": "^1.90.0",
    "@tanstack/react-query": "^5.60.0",
    "zustand": "^5.0.0",
    "react-hook-form": "^7.54.0",
    "@hookform/resolvers": "^3.9.0",
    "zod": "^3.23.0",
    "clsx": "^2.1.0",
    "tailwind-merge": "^2.6.0",
    "class-variance-authority": "^0.7.0",
    "lucide-react": "^0.460.0",
    "@radix-ui/react-slot": "^1.1.0",
    "@radix-ui/react-dialog": "^1.1.0",
    "@radix-ui/react-dropdown-menu": "^2.1.0",
    "@radix-ui/react-select": "^2.1.0",
    "@radix-ui/react-label": "^2.1.0",
    "@radix-ui/react-separator": "^1.1.0",
    "@radix-ui/react-avatar": "^1.1.0",
    "sonner": "^1.7.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "autoprefixer": "^10.4.0",
    "postcss": "^8.4.0",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0"
  }
}
```

**Step 2: Create `apps/driver/vite.config.ts`**

Copy from `apps/web/vite.config.ts` but change port to 5174:
```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: Number(process.env.DRIVER_PORT) || 5174,
  },
});
```

**Step 3: Create `apps/driver/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

**Step 4: Copy `tailwind.config.ts` and `postcss.config.js` from `apps/web/`**

Exact copies — same theme, same CSS variable system.

**Step 5: Create `apps/driver/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="theme-color" content="#16a34a" />
    <meta name="description" content="Where's My Truck - Driver App" />
    <link rel="manifest" href="/manifest.json" />
    <title>WMT Driver</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**Step 6: Create `apps/driver/src/main.tsx`**

```typescript
import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { router } from '@/router';
import { Toaster } from 'sonner';
import '@/index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60 * 1000, retry: 1 },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-center" />
    </QueryClientProvider>
  </React.StrictMode>,
);
```

**Step 7: Create `apps/driver/src/index.css`**

Copy from `apps/web/src/index.css` — same CSS variables and Tailwind directives.

**Step 8: Create `apps/driver/src/lib/utils.ts` and `apps/driver/src/lib/api.ts`**

- `utils.ts`: `cn()` function using `clsx` + `tailwind-merge` (same as web)
- `api.ts`: API client class with `get/post/patch/delete/uploadFile` methods, token management, `VITE_API_URL` env var (same pattern as web but default to `http://localhost:3001/api`)

**Step 9: Create `apps/driver/src/vite-env.d.ts`**

```typescript
/// <reference types="vite/client" />
```

**Step 10: Add `dev:driver` to root `package.json` scripts**

Add: `"dev:driver": "bun run --filter driver dev"`

**Step 11: Update CORS in `apps/api/src/index.ts`**

Change CORS origin to accept both web and driver origins:
```typescript
.use(cors({
  origin: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:5174').split(','),
  credentials: true,
}))
```

**Step 12: Run `bun install` and verify dev server starts**

Run: `cd apps/driver && bun install && bun run dev`
Expected: Vite dev server on port 5174

**Step 13: Commit**

```bash
git add apps/driver/ package.json apps/api/src/index.ts
git commit -m "feat(driver): scaffold driver PWA app with Vite + Tailwind"
```

---

## Task 2: Copy shadcn/ui components + auth store + router shell

**Files:**
- Create: `apps/driver/src/components/ui/` (copy all from `apps/web/src/components/ui/`)
- Create: `apps/driver/src/stores/auth.ts`
- Create: `apps/driver/src/router.tsx`
- Create: `apps/driver/src/pages/login.tsx` (placeholder)
- Create: `apps/driver/src/pages/dashboard.tsx` (placeholder)
- Create: `apps/driver/src/layouts/app-layout.tsx` (placeholder)

**Step 1: Copy all shadcn/ui components**

Copy entire `apps/web/src/components/ui/` directory to `apps/driver/src/components/ui/`. Files: button, input, label, card, table, badge, dialog, select, separator, avatar, dropdown-menu, sheet.

**Step 2: Create `apps/driver/src/stores/auth.ts`**

Same pattern as `apps/web/src/stores/auth.ts`:
- Zustand store with `user`, `isAuthenticated`, `login`, `logout`, `setUser`
- Persists token + user JSON in localStorage
- Calls `api.setToken()` on init and login
- Login via `POST /auth/login`
- Add driver role guard: after login, verify `user.role === 'driver'`, reject with error if not

**Step 3: Create `apps/driver/src/router.tsx`**

TanStack Router with these routes:
- `/login` — public, redirects to `/` if authenticated
- `/` (authenticated layout) — requires auth, wraps in AppLayout with bottom nav
  - `/` — Dashboard (index route)
  - `/trips` — Trips list
  - `/trips/$tripId` — Trip detail
  - `/trips/$tripId/update-status` — Status update form
  - `/trips/$tripId/pod` — POD submission
  - `/track` — GPS tracking
  - `/profile` — Driver profile

**Step 4: Create placeholder pages**

Each page exports a named component with a simple heading for now:
- `apps/driver/src/pages/login.tsx` — `LoginPage`
- `apps/driver/src/pages/dashboard.tsx` — `DashboardPage`

**Step 5: Create placeholder layout**

`apps/driver/src/layouts/app-layout.tsx` — just renders children with `<Outlet />`

**Step 6: Verify routing works**

Run: dev server, navigate to `http://localhost:5174/login`
Expected: See placeholder login page

**Step 7: Commit**

```bash
git add apps/driver/src/
git commit -m "feat(driver): add shadcn components, auth store, and router shell"
```

---

## Task 3: Login page + app layout with bottom navigation

**Files:**
- Modify: `apps/driver/src/pages/login.tsx`
- Modify: `apps/driver/src/layouts/app-layout.tsx`

**Step 1: Implement login page**

Full login form with:
- Email + password fields (React Hook Form + Zod validation)
- "Where's My Truck" branding with green truck icon
- "Driver App" subtitle
- Error display for invalid credentials
- Loading state on submit button
- On success: navigate to `/`
- Driver role check: if `user.role !== 'driver'`, show error "This app is for drivers only"
- Mobile-optimized: full-screen centered card, large touch targets

**Step 2: Implement app layout with bottom navigation**

`apps/driver/src/layouts/app-layout.tsx`:
- Top bar: driver name + vehicle plate on left, avatar dropdown (profile, logout) on right
- Main content area: `<Outlet />` with `pb-16` for bottom nav spacing
- Bottom navigation bar (fixed, `h-16`): 4 tabs
  - Home (Home icon) → `/`
  - Trips (Truck icon) → `/trips`
  - Track (MapPin icon) → `/track`
  - Profile (User icon) → `/profile`
- Active tab highlighted with primary color
- Uses `useLocation()` from TanStack Router to determine active tab

**Step 3: Verify login → dashboard flow**

Run: dev server, login with driver credentials
Expected: See dashboard placeholder with bottom nav

**Step 4: Commit**

```bash
git add apps/driver/src/
git commit -m "feat(driver): implement login page and bottom navigation layout"
```

---

## Task 4: Dashboard page

**Files:**
- Modify: `apps/driver/src/pages/dashboard.tsx`

**Step 1: Implement dashboard**

Components:
- **Greeting header**: "Selamat Pagi/Siang/Sore, {name}" based on time of day + vehicle plate + org name
- **Stat cards row** (3 cards, horizontal scroll on small screens):
  - Active Trips (yellow) — count of trips with status between entrance_mdc and unloading_finish
  - Pending Today (blue) — count of trips with status = planned
  - Done Today (green) — count of trips with status = completed
- **GPS tracking indicator**: green dot if active, gray if off. "Last sent: Xm ago"
- **Active Trip card**: if there's an active trip, show trip code, DO count, route (plant → distributor), current status badge, "Update Status →" button linking to trip detail
- **Next Up card**: next planned trip preview (dimmer styling)

Data fetching:
- `GET /api/delivery-status?driverId={userId}` — get all delivery statuses for this driver
- Group by tripId client-side, compute stats from status values
- Use TanStack Query with `queryKey: ['driver-dashboard']`, `refetchInterval: 30000` for live updates

**Step 2: Verify dashboard displays data**

Run: dev server, login as driver
Expected: Dashboard with stat cards and active trip card (or empty state if no trips)

**Step 3: Commit**

```bash
git add apps/driver/src/pages/dashboard.tsx
git commit -m "feat(driver): implement dashboard with stats and active trip card"
```

---

## Task 5: Trips list page

**Files:**
- Create: `apps/driver/src/pages/trips.tsx`
- Modify: `apps/driver/src/router.tsx` (wire up route)

**Step 1: Implement trips list**

Components:
- **Tab filter bar**: Active | Upcoming | Done (horizontal, sticky under top bar)
  - Active = trips where any DO has status between entrance_mdc and unloading_finish
  - Upcoming = trips where all DOs are planned
  - Done = trips where all DOs are completed
- **Trip cards** (vertical list, pull-to-refresh via refetch):
  - Trip code (bold)
  - DO count + route summary (first plant → first distributor)
  - Status badge with color (planned=gray, in-progress=yellow, completed=green)
  - Last updated timestamp
  - Tap → navigate to `/trips/{tripId}`
- **Empty state**: "No {active/upcoming/completed} trips" with truck illustration

Data fetching:
- Same `GET /api/delivery-status` endpoint
- Group by trip client-side, filter by tab selection
- TanStack Query with `queryKey: ['driver-trips']`

**Step 2: Verify trips list with tab filtering**

Run: navigate to Trips tab
Expected: See filtered trip cards with correct status badges

**Step 3: Commit**

```bash
git add apps/driver/src/pages/trips.tsx apps/driver/src/router.tsx
git commit -m "feat(driver): implement trips list with active/upcoming/done tabs"
```

---

## Task 6: Trip detail page with stepper

**Files:**
- Create: `apps/driver/src/pages/trip-detail.tsx`
- Modify: `apps/driver/src/router.tsx` (wire up `/trips/$tripId`)

**Step 1: Implement trip detail**

Components:
- **Header**: back arrow + trip code, vehicle plate, DO count
- **Progress bar**: horizontal bar showing X/9 stages complete (with percentage)
- **Stepper** (vertical, scrollable):
  - 9 stages listed: planned, entrance_mdc, stuffing_start, stuffing_finish, exit_mdc, arrival_destination, unloading_start, unloading_finish, completed
  - Each stage: icon (check for done, arrow for current, circle for pending), label, timestamp if completed
  - Current stage highlighted with primary color background
- **Update Status button**: large, full-width, primary color. Shows "Update to: {next stage name}". Links to `/trips/{tripId}/update-status`. Disabled if trip is completed.
- **Delivery Orders section**: collapsible list of DO cards
  - Each DO: DO number, plant name, distributor name + city, volume CBM, weight KG, individual status badge
- **Submit POD button**: appears only when all DOs in trip are completed. Links to `/trips/{tripId}/pod`

Data fetching:
- `GET /api/delivery-status?tripId={tripId}` — get all delivery statuses for this trip
- Determine furthest stage across all DOs for the stepper

Stage display names (Indonesian-friendly):
```
planned → Direncanakan
entrance_mdc → Masuk MDC
stuffing_start → Mulai Stuffing
stuffing_finish → Selesai Stuffing
exit_mdc → Keluar MDC
arrival_destination → Tiba di Tujuan
unloading_start → Mulai Bongkar
unloading_finish → Selesai Bongkar
completed → Selesai
```

**Step 2: Verify trip detail with stepper**

Run: navigate to a trip from trips list
Expected: See stepper with correct stage progression and DO cards

**Step 3: Commit**

```bash
git add apps/driver/src/pages/trip-detail.tsx apps/driver/src/router.tsx
git commit -m "feat(driver): implement trip detail page with delivery stepper"
```

---

## Task 7: Status update form (dynamic per stage)

**Files:**
- Create: `apps/driver/src/pages/update-status.tsx`
- Create: `apps/driver/src/hooks/use-camera.ts`
- Modify: `apps/driver/src/router.tsx` (wire up `/trips/$tripId/update-status`)

**Step 1: Create camera hook**

`apps/driver/src/hooks/use-camera.ts`:
- `useCamera()` hook that manages a hidden `<input type="file" accept="image/*" capture="environment">`
- Returns `{ capturedImage: File | null, preview: string | null, openCamera: () => void, reset: () => void }`
- `openCamera()` triggers the file input click
- On file selected: create object URL for preview, store File
- `reset()` clears state and revokes object URL

**Step 2: Implement status update page**

Dynamic form that changes fields based on the next valid transition:

- **Header**: "Update Status" + trip code, transitioning to: "{next stage name}" badge
- **Stage-specific form fields** (rendered conditionally):

  **entrance_mdc:**
  - Vehicle plate (auto-filled from trip, editable text input)
  - Driver phone (auto-filled from user, editable)
  - Document checklist (4 toggle switches): KTP, SIM, STNK, KIR
  - Truck photo (camera button → preview → retake option)

  **stuffing_start / stuffing_finish / unloading_start / unloading_finish:**
  - Notes (optional textarea)
  - Timestamp auto-captured (shown as read-only)

  **exit_mdc:**
  - Exit volume CBM (number input, required)
  - Exit vehicle plate (auto-filled, editable)
  - Exit driver phone (auto-filled, editable)

  **arrival_destination:**
  - GPS coordinates auto-captured (shown as read-only lat/lng)
  - Timestamp auto-captured

  **completed:**
  - Timestamp auto-captured
  - Summary of the trip

- **Confirm button**: "Confirm {stage name}" — full-width, primary
- On submit:
  1. If photo required, upload to Garage via `POST /api/uploads/presign` → PUT to pre-signed URL
  2. Call `PATCH /api/delivery-status/:id/{stage-endpoint}` with metadata
  3. On success: toast "Status updated", navigate back to trip detail
  4. On error: show error message, keep form populated

Form validation: Zod schemas per stage, React Hook Form with `zodResolver`.

**Step 3: Verify entrance_mdc form with photo capture**

Run: open a planned trip, tap Update Status
Expected: See entrance_mdc form with document checklist and camera button

**Step 4: Commit**

```bash
git add apps/driver/src/pages/update-status.tsx apps/driver/src/hooks/use-camera.ts apps/driver/src/router.tsx
git commit -m "feat(driver): implement dynamic status update form with camera capture"
```

---

## Task 8: POD submission page

**Files:**
- Create: `apps/driver/src/pages/pod-submit.tsx`
- Modify: `apps/driver/src/router.tsx` (wire up `/trips/$tripId/pod`)

**Step 1: Implement POD submission**

Components:
- **Header**: "Submit POD" + trip code
- **DO selector**: if trip has multiple DOs, show selectable list. Each DO card shows: DO number, distributor name, submission status (not submitted / submitted / verified / rejected)
- **Photo capture**: camera button + gallery option. Preview with retake. Uses `useCamera()` hook.
- **Submit button**: "Submit POD" — uploads photo to Garage `pod-documents` bucket, then calls `POST /api/pod` with `{ deliveryOrderId, documentKey, vendorOrgId, vehiclePlate }`
- **Status display**: after submission, show current status. If rejected, show rejection reason + "Resubmit" button
- **Already submitted**: if POD already submitted and verified, show green checkmark + "Verified" badge

Data fetching:
- `GET /api/pod?tripId={tripId}` — check existing POD submissions for this trip's DOs

**Step 2: Verify POD submission flow**

Run: navigate to a completed trip, tap Submit POD
Expected: See DO list with photo capture, submit successfully

**Step 3: Commit**

```bash
git add apps/driver/src/pages/pod-submit.tsx apps/driver/src/router.tsx
git commit -m "feat(driver): implement POD submission with photo capture"
```

---

## Task 9: GPS tracking page + store

**Files:**
- Create: `apps/driver/src/stores/gps.ts`
- Create: `apps/driver/src/pages/track.tsx`
- Modify: `apps/driver/src/router.tsx` (wire up `/track`)

**Step 1: Create GPS store (Zustand)**

`apps/driver/src/stores/gps.ts`:
```typescript
interface GpsState {
  isTracking: boolean;
  watchId: number | null;
  lastPosition: { latitude: number; longitude: number; accuracy: number } | null;
  lastSentAt: Date | null;
  broadcastCount: number;
  startTime: Date | null;
  activeTripId: string | null;
  startTracking: (tripId: string) => void;
  stopTracking: () => void;
}
```

- `startTracking(tripId)`: calls `navigator.geolocation.watchPosition()` with `enableHighAccuracy: true`, stores watchId
- Sets up 30-second interval: POST to `/api/gps/location` with `{ tripId, latitude, longitude, accuracy, speed, heading, timestamp }`
- Increments `broadcastCount` on each send
- `stopTracking()`: calls `navigator.geolocation.clearWatch(watchId)`, clears interval
- Persists `isTracking` and `activeTripId` in localStorage so tracking survives page refreshes

**Step 2: Implement track page**

Components:
- **Large toggle**: circle with ON/OFF state, green when active, gray when off
- **Status text**: "Broadcasting every 30 sec" when on, "Tracking is off" when off
- **Current position** (when tracking): lat, lng, accuracy in meters
- **Last sent**: relative time ("30s ago", "1m ago")
- **Active trip reference**: trip code if tracking is linked to a trip
- **Today's stats**: broadcasts sent, uptime (calculated from startTime), estimated distance (simple haversine from cumulative position changes)
- **Start/Stop button**: full-width, toggles tracking. Shows permission request explanation before first start.

**Step 3: Verify GPS tracking toggle**

Run: navigate to Track tab, toggle on
Expected: Browser requests GPS permission, shows current position, counter increments

**Step 4: Commit**

```bash
git add apps/driver/src/stores/gps.ts apps/driver/src/pages/track.tsx apps/driver/src/router.tsx
git commit -m "feat(driver): implement GPS tracking page with location broadcasting"
```

---

## Task 10: Profile page

**Files:**
- Create: `apps/driver/src/pages/profile.tsx`
- Modify: `apps/driver/src/router.tsx` (wire up `/profile`)

**Step 1: Implement profile page**

Components:
- **Avatar section**: large avatar with initials, driver name, email, phone
- **Organization card**: org name from user data
- **Vehicle card**: plate number, capacity CBM/KG (fetched from `/api/vehicles` filtered by driver assignment or from trip data)
- **Monthly stats card**: trips completed, DOs delivered, PODs submitted (computed from delivery status data for current month)
- **App version**: "v1.0.0"
- **Logout button**: red outline button, calls `auth.logout()`, navigates to `/login`

Data fetching:
- `GET /api/auth/me` — user info (already in auth store)
- `GET /api/delivery-status` with date range for current month — compute stats

**Step 2: Verify profile page**

Run: navigate to Profile tab
Expected: See driver info, vehicle, monthly stats, logout button

**Step 3: Commit**

```bash
git add apps/driver/src/pages/profile.tsx apps/driver/src/router.tsx
git commit -m "feat(driver): implement profile page with stats and logout"
```

---

## Task 11: Backend — GPS location endpoints + DB table

**Files:**
- Create: `packages/db/src/schema/location-logs.ts`
- Modify: `packages/db/src/schema/index.ts` (export new table)
- Create: `apps/api/src/routes/gps.ts`
- Modify: `apps/api/src/index.ts` (register GPS routes)

**Step 1: Create `location_logs` table schema**

`packages/db/src/schema/location-logs.ts`:
```typescript
import { pgTable, uuid, decimal, timestamp, index } from 'drizzle-orm/pg-core';
import { trips } from './trips';
import { users } from './users';

export const locationLogs = pgTable(
  'location_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id').references(() => trips.id).notNull(),
    driverId: uuid('driver_id').references(() => users.id).notNull(),
    latitude: decimal('latitude', { precision: 10, scale: 7 }).notNull(),
    longitude: decimal('longitude', { precision: 10, scale: 7 }).notNull(),
    accuracy: decimal('accuracy', { precision: 6, scale: 1 }),
    speed: decimal('speed', { precision: 5, scale: 1 }),
    heading: decimal('heading', { precision: 5, scale: 1 }),
    timestamp: timestamp('timestamp').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('location_logs_trip_id_idx').on(table.tripId),
    index('location_logs_driver_id_idx').on(table.driverId),
    index('location_logs_timestamp_idx').on(table.timestamp),
  ],
);
```

**Step 2: Export from schema index**

Add to `packages/db/src/schema/index.ts`:
```typescript
export { locationLogs } from './location-logs';
```

**Step 3: Generate and run migration**

Run: `bun run db:generate && bun run db:migrate`

**Step 4: Create GPS API routes**

`apps/api/src/routes/gps.ts`:
```typescript
import { Elysia, t } from 'elysia';
import { eq, desc } from 'drizzle-orm';
import { db } from '@wmt/db';
import { locationLogs } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';

export const gpsRoutes = new Elysia({ prefix: '/gps' })
  .use(jwtPlugin)
  .post(
    '/location',
    async ({ body, user }) => {
      const log = await db
        .insert(locationLogs)
        .values({
          tripId: body.tripId,
          driverId: user.sub,
          latitude: body.latitude.toString(),
          longitude: body.longitude.toString(),
          accuracy: body.accuracy?.toString(),
          speed: body.speed?.toString(),
          heading: body.heading?.toString(),
          timestamp: new Date(body.timestamp),
        })
        .returning({ id: locationLogs.id });

      return { success: true, id: log[0].id };
    },
    {
      auth: true,
      body: t.Object({
        tripId: t.String(),
        latitude: t.Number(),
        longitude: t.Number(),
        accuracy: t.Optional(t.Number()),
        speed: t.Optional(t.Number()),
        heading: t.Optional(t.Number()),
        timestamp: t.String(),
      }),
    },
  )
  .get(
    '/latest/:tripId',
    async ({ params }) => {
      const latest = await db
        .select()
        .from(locationLogs)
        .where(eq(locationLogs.tripId, params.tripId))
        .orderBy(desc(locationLogs.timestamp))
        .limit(1);

      return latest[0] || null;
    },
    {
      auth: true,
      params: t.Object({
        tripId: t.String(),
      }),
    },
  );
```

**Step 5: Register GPS routes in API index**

Add to `apps/api/src/index.ts`:
```typescript
import { gpsRoutes } from './routes/gps';
// ... in the .group('/api') chain:
.use(gpsRoutes)
```

**Step 6: Verify GPS endpoint**

Run: `curl -X POST http://localhost:3001/api/gps/location -H "Authorization: Bearer {token}" -H "Content-Type: application/json" -d '{"tripId":"...","latitude":-6.59,"longitude":106.89,"timestamp":"2026-02-22T14:00:00Z"}'`
Expected: `{"success": true, "id": "..."}`

**Step 7: Commit**

```bash
git add packages/db/src/schema/location-logs.ts packages/db/src/schema/index.ts apps/api/src/routes/gps.ts apps/api/src/index.ts
git commit -m "feat(api): add GPS location tracking endpoints and location_logs table"
```

---

## Task 12: PWA manifest + service worker

**Files:**
- Create: `apps/driver/public/manifest.json`
- Create: `apps/driver/public/icons/` (placeholder icons)
- Create: `apps/driver/src/sw.ts` (basic service worker)
- Modify: `apps/driver/src/main.tsx` (register service worker)

**Step 1: Create web manifest**

`apps/driver/public/manifest.json`:
```json
{
  "name": "Where's My Truck - Driver",
  "short_name": "WMT Driver",
  "description": "Driver tracking app for Where's My Truck fleet management",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#16a34a",
  "orientation": "portrait",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

**Step 2: Create placeholder icons**

Generate simple green truck icons at 192x192 and 512x512 (can use a simple SVG-to-PNG or placeholder).

**Step 3: Create basic service worker**

App shell caching only (no data caching since we're online-only):
```typescript
const CACHE_NAME = 'wmt-driver-v1';
const SHELL_URLS = ['/', '/index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS))
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('/index.html'))
    );
  }
});
```

**Step 4: Register service worker in main.tsx**

Add at bottom of `main.tsx`:
```typescript
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
```

**Step 5: Verify PWA install prompt**

Run: open in Chrome mobile, check for "Add to Home Screen" prompt
Expected: PWA installable with correct name and icon

**Step 6: Commit**

```bash
git add apps/driver/public/ apps/driver/src/sw.ts apps/driver/src/main.tsx
git commit -m "feat(driver): add PWA manifest and service worker for installability"
```

---

## Task 13: Integration testing + polish

**Files:**
- Modify: various pages for edge cases and loading states

**Step 1: Add loading skeletons to all pages**

Each page should show a loading skeleton while TanStack Query is fetching:
- Dashboard: 3 skeleton stat cards + skeleton trip card
- Trips: skeleton list items
- Trip detail: skeleton stepper + skeleton DO cards
- Profile: skeleton avatar + skeleton cards

**Step 2: Add error boundaries**

Create `apps/driver/src/components/error-boundary.tsx`:
- Catches React render errors
- Shows "Something went wrong" with retry button
- Wrap each page route in error boundary

**Step 3: Add empty states**

- Dashboard: "No trips assigned yet" with truck illustration when no data
- Trips: "No {tab} trips" per tab
- POD: "All PODs submitted" when everything is done

**Step 4: Add pull-to-refresh on trips list**

Use `onTouchStart/onTouchMove/onTouchEnd` with `queryClient.invalidateQueries()` to implement pull-to-refresh.

**Step 5: Mobile UX polish**

- All buttons minimum `h-12` for touch targets
- Form inputs `h-12` with `text-base` (prevents iOS zoom)
- Safe area insets for bottom nav: `pb-[env(safe-area-inset-bottom)]`
- Haptic feedback on status transitions (if available via `navigator.vibrate`)
- Disable text selection on nav elements

**Step 6: Commit**

```bash
git add apps/driver/src/
git commit -m "feat(driver): add loading states, error boundaries, and mobile UX polish"
```
