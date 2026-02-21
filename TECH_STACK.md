# Where's My Truck - Tech Stack

## Runtime & Language
- **Runtime**: Bun (native TypeScript execution, no tsc/esbuild step)
- **Language**: TypeScript throughout (frontend + backend)

## Backend
- **Framework**: Elysia (Bun-native, fastest Bun framework, end-to-end type safety)
- **ORM**: Drizzle ORM (TypeScript-first, zero runtime overhead, works natively with Bun)
- **Database**: PostgreSQL 16
- **Cache / Pub-Sub**: Redis 7 (dashboard KPI caching, WebSocket fan-out)
- **Object Storage**: Garage (S3-compatible, self-hosted, replaces MinIO)
- **Auth**: Elysia + JWT plugin with RBAC middleware

## Frontend
- **Framework**: React 18 (Vite bundler via Bun)
- **UI Library**: shadcn/ui (copy-paste Radix primitives + Tailwind CSS)
- **State Management**: TanStack Query (server state) + Zustand (client state)
- **Routing**: TanStack Router (type-safe file-based routing)
- **Forms**: React Hook Form + Zod validation
- **Tables**: TanStack Table (sorting, filtering, pagination)
- **Maps**: OpenLayers 10 (with abstraction layer for swappable providers)
- **Charts**: Recharts (dashboard KPIs)

## Maps Architecture (Interchangeable)
```
src/lib/map/
├── provider.ts          # MapProvider interface
├── openlayers.ts        # OpenLayers implementation (default)
├── maplibre.ts          # MapLibre GL JS implementation (optional)
└── index.ts             # Factory: reads MAP_PROVIDER env var
```
The map layer exposes a `MapProvider` interface:
```typescript
interface MapProvider {
  createMap(container: HTMLElement, options: MapOptions): MapInstance
  addMarker(map: MapInstance, position: LatLng, options?: MarkerOptions): Marker
  addRoute(map: MapInstance, points: LatLng[], options?: RouteOptions): Route
  fitBounds(map: MapInstance, bounds: Bounds): void
  onMarkerClick(marker: Marker, handler: () => void): void
  destroy(map: MapInstance): void
}
```
Switching providers requires only changing `MAP_PROVIDER=openlayers|maplibre` in `.env`.

## Garage (S3-Compatible Storage)
- Buckets: `pod-documents`, `truck-photos`, `driver-docs`, `exports`
- Access via `@aws-sdk/client-s3` (Garage is wire-compatible with S3 API)
- Pre-signed URLs for direct browser uploads (bypass backend for large files)

## Project Structure
```
frisianflag/
├── apps/
│   ├── web/              # React frontend (Vite + Bun)
│   └── api/              # Elysia backend (Bun)
├── packages/
│   ├── db/               # Drizzle schema, migrations, seed
│   ├── shared/           # Shared types, Zod schemas, constants
│   └── s3/               # Garage/S3 client wrapper
├── docker-compose.yml    # PostgreSQL, Redis, Garage
├── drizzle.config.ts
└── package.json          # Bun workspace root
```

## Dev Environment
```bash
bun install              # Install all workspace deps
docker compose up -d     # PostgreSQL + Redis + Garage
bun run db:migrate       # Run Drizzle migrations
bun run db:seed          # Seed test data
bun run dev              # Starts both api (port 3000) and web (port 5173)
```
