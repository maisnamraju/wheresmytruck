# Phase 4 - Realtime Dashboard & Tracking

## Goal
Build the main dashboard with KPI cards, performance metrics, and a realtime tracking table that shows live order/truck positions. This is the "control tower" view that gives FFI planners full visibility.

## Duration: Weeks 10-11

## Depends On: Phase 3 (delivery statuses feeding live data)

---

## 1. Dashboard KPIs

### Metrics (matching Mostrans dashboard layout)

**Left Panel — Order Status Summary**
```
┌─────────────────────┐
│  📋 515              │
│  Total Pesanan       │
│                      │
│  ❌ 18               │
│  Batal               │
│                      │
│  ⏳ 30               │
│  Belum Konfirmasi    │
│                      │
│  ✅ 467              │
│  Sudah Konfirmasi    │
│                      │
│  📍 145              │
│  Belum Datang        │
│                      │
│  🏁 322              │
│  Sudah Datang        │
└─────────────────────┘
```

**Top Cards — Monthly Stats**
```
Pesanan: 2288 (Bulan Ini)
Tepat Waktu: 1270
Terlambat: 927
Batal: 91
```

**Performance Bars**
```
Total Konfirmasi:          467   96%  ████████████████░░
Total Kedatangan:          322   69%  █████████████░░░░░
Penggunaan Truk:             0    0%  ░░░░░░░░░░░░░░░░░
Total Pengiriman:          266   57%  ███████████░░░░░░░
Kedatangan Tepat Waktu:    193   60%  ████████████░░░░░░
```

### Data Source Queries

```typescript
// apps/api/src/services/dashboard.service.ts

async function getDashboardStats(filters: { dateFrom, dateTo, orgId? }) {
  // Order status counts
  const orderStats = await db.select({
    total: count(),
    cancelled: count(sql`CASE WHEN status = 'cancelled' THEN 1 END`),
    unconfirmed: count(sql`CASE WHEN status = 'pending' THEN 1 END`),
    confirmed: count(sql`CASE WHEN status = 'confirmed' THEN 1 END`),
    notArrived: count(sql`CASE WHEN current_status IN ('planned','entrance_mdc','stuffing_start','stuffing_finish','exit_mdc') THEN 1 END`),
    arrived: count(sql`CASE WHEN current_status IN ('arrival_destination','unloading_start','unloading_finish','completed') THEN 1 END`),
  }).from(allocations)
    .leftJoin(deliveryStatuses, eq(...))
    .where(between(allocations.allocationDate, filters.dateFrom, filters.dateTo));

  // Monthly aggregates
  const monthlyStats = await db.select({
    totalOrders: count(),
    onTime: count(sql`CASE WHEN completed_at <= expected_arrival THEN 1 END`),
    late: count(sql`CASE WHEN completed_at > expected_arrival THEN 1 END`),
    cancelled: count(sql`CASE WHEN status = 'cancelled' THEN 1 END`),
  }).from(...)
    .where(sql`date_trunc('month', created_at) = date_trunc('month', now())`);

  // Performance percentages
  const performance = {
    confirmationRate: (confirmed / total * 100),
    arrivalRate: (arrived / total * 100),
    truckUtilization: (activeTrips / totalVehicles * 100),
    deliveryRate: (completed / total * 100),
    onTimeRate: (onTime / arrived * 100),
  };

  return { orderStats, monthlyStats, performance };
}
```

### Caching Strategy
```
Dashboard stats are expensive queries. Cache in Redis with 60s TTL:

Key:   dashboard:{orgId}:{dateFrom}:{dateTo}
TTL:   60 seconds
Invalidation: Status change events bump a version counter
```

---

## 2. Realtime Tracking Table

### Web Layout (matches Mostrans "Maersk Tracking Order" view)
```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Realtime Tracking Order                          [🔍 Search] [CSV ↓]     │
├──────────────────────────────────────────────────────────────────────────────┤
│  Date: [14/03/2025 - 20/03/2025]   Company: [All ▾]                       │
├─────┬────────┬──────────┬──────┬─────┬──────┬───────┬────────┬─────┬──────┤
│ #   │ DO     │ Ship-to  │ Inc. │ Plan│ MDC  │ City  │ Tonnage│ Vol │ Veh  │
│     │ Number │ Party    │      │ ID  │      │       │        │     │      │
├─────┼────────┼──────────┼──────┼─────┼──────┼───────┼────────┼─────┼──────┤
│     │        │          │      │     │      │       │        │     │      │
│     │        │ (cont.)  │      │     │      │       │        │     │      │
│ ... │ ...    │          │      │     │      │       │        │     │      │
├─────┴────────┴──────────┴──────┴─────┴──────┴───────┴────────┴─────┴──────┤
│                                                                           │
│  Additional columns (horizontal scroll):                                   │
│  Vehicle | Pickup Date | Pickup Time | Closing Date | ETD | Status        │
│                                                                           │
│  Status column shows colored badges:                                       │
│  🔵 Planned  🟡 Entrance  🟠 Stuffing  🟣 Exit  🟢 Arrived  ✅ Done      │
└───────────────────────────────────────────────────────────────────────────────┘
```

### Tracking API
```
GET /api/tracking
  ?dateFrom=2025-03-14
  &dateTo=2025-03-20
  &orgId=...           (optional, FFI sees all)
  &search=keyword      (DO number, vehicle plate, driver name)
  &status=exit_mdc     (filter by current status)
  &page=1&limit=50
  &sort=pickup_date&order=desc

Response:
{
  data: TrackingRow[],
  total: number,
  page: number,
  limit: number,
}
```

### CSV Export
```
GET /api/tracking/export/csv?dateFrom=...&dateTo=...
  → Generates CSV, uploads to Garage exports/ bucket
  → Returns pre-signed download URL
  → CSV includes all columns visible in the tracking table
```

---

## 3. WebSocket Layer (Live Updates)

### Architecture
```
Browser ←→ WebSocket ←→ Elysia WS Handler ←→ Redis Pub/Sub ←→ Status Change Events
```

### Elysia WebSocket Setup
```typescript
// apps/api/src/routes/ws.ts
import { Elysia } from 'elysia';

export const wsRoutes = new Elysia()
  .ws('/ws/tracking', {
    open(ws) {
      // Subscribe to Redis channel
      const subscriber = redis.duplicate();
      subscriber.subscribe('delivery:status_changed');
      subscriber.on('message', (channel, message) => {
        const event = JSON.parse(message);
        // Filter by user's org if vendor, send all if FFI
        if (shouldReceive(ws.data.user, event)) {
          ws.send(event);
        }
      });
      ws.data.subscriber = subscriber;
    },
    close(ws) {
      ws.data.subscriber?.unsubscribe();
      ws.data.subscriber?.quit();
    },
    message(ws, message) {
      // Client can send filter preferences
      // e.g., { type: 'filter', status: 'exit_mdc' }
    },
  });
```

### Frontend WebSocket Hook
```typescript
// apps/web/src/hooks/useTrackingUpdates.ts
export function useTrackingUpdates(onUpdate: (event: StatusChangeEvent) => void) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const ws = new WebSocket(`${WS_URL}/ws/tracking`);
    ws.onmessage = (e) => {
      const event = JSON.parse(e.data);
      onUpdate(event);
      // Invalidate relevant queries to refresh data
      queryClient.invalidateQueries({ queryKey: ['tracking'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    };
    return () => ws.close();
  }, []);
}
```

---

## 4. Map Integration (OpenLayers)

### Tracking Map View
Optional map view toggled via a button on the tracking page. Shows truck positions on a map of Indonesia.

```typescript
// apps/web/src/lib/map/provider.ts
export interface MapProvider {
  createMap(container: HTMLElement, options: MapOptions): MapInstance;
  addMarker(map: MapInstance, position: LatLng, options?: MarkerOptions): Marker;
  addRoute(map: MapInstance, points: LatLng[], style?: RouteStyle): Route;
  addCluster(map: MapInstance, markers: Marker[]): void;
  fitBounds(map: MapInstance, bounds: Bounds): void;
  removeMarker(map: MapInstance, marker: Marker): void;
  onMarkerClick(marker: Marker, handler: (data: any) => void): void;
  destroy(map: MapInstance): void;
}

export interface MapOptions {
  center: LatLng;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
}

export type LatLng = { lat: number; lng: number };
```

### OpenLayers Implementation
```typescript
// apps/web/src/lib/map/openlayers.ts
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import { fromLonLat } from 'ol/proj';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import { Cluster } from 'ol/source';

export class OpenLayersProvider implements MapProvider {
  createMap(container: HTMLElement, options: MapOptions): Map {
    return new Map({
      target: container,
      layers: [new TileLayer({ source: new OSM() })],
      view: new View({
        center: fromLonLat([options.center.lng, options.center.lat]),
        zoom: options.zoom,
      }),
    });
  }
  // ... marker, route, cluster implementations
}
```

### Map View Layout
```
┌──────────────────────────────────────────────────────────┐
│  [Table View] [Map View]                                 │
├──────────────────────────────────────────────────────────┤
│                                                          │
│   ┌──────────────────────────────────────────────────┐   │
│   │                   MAP                            │   │
│   │                                                  │   │
│   │    🔵 Planned trucks                             │   │
│   │    🟡 At MDC                                     │   │
│   │    🟠 In Transit                                 │   │
│   │    🟢 Arrived                                    │   │
│   │                                                  │   │
│   │   [A] Jakarta ─────────── [B] Madiun             │   │
│   │      Origin                  Destination         │   │
│   │                                                  │   │
│   │   Click marker → popup with trip details         │   │
│   └──────────────────────────────────────────────────┘   │
│                                                          │
│   Legend: 🔵 Planned  🟡 MDC  🟠 Transit  🟢 Arrived    │
└──────────────────────────────────────────────────────────┘
```

### Marker Popup
```
┌─────────────────────────────┐
│ Trip: TRIP-20250822001      │
│ Vehicle: B9167TFY           │
│ Driver: Dian                │
│ Status: In Transit          │
│ From: Kara Ancol            │
│ To: PT Alam Anugerah (MDN)  │
│ ETA: 17 Mar, 12:45          │
│ [View Details →]            │
└─────────────────────────────┘
```

---

## 5. Dashboard Page Layout

```
┌───────────────────────────────────────────────────────────────────┐
│  Dashboard                                                        │
│  Company: [All ▾]  [All ▾]   Date: [14/03/2025 - 20/03/2025]    │
├───────────────────┬───────────────────────────────────────────────┤
│                   │  Status Pesanan                               │
│  📋 515           │  ┌─────────────────────────────────────────┐  │
│  Total Pesanan    │  │ Pesanan    Tepat Waktu  Terlambat  Batal│  │
│                   │  │ 2288       1270         927        91   │  │
│  ❌ 18            │  │ Bulan Ini  Bulan Ini    Bulan Ini  Bulan│  │
│  Batal            │  └─────────────────────────────────────────┘  │
│                   │                                               │
│  ⏳ 30            │  Performa                                     │
│  Belum            │  ┌─────────────────────────────────────────┐  │
│  Konfirmasi       │  │ Total Konfirmasi  467  96% ████████░   │  │
│                   │  │ Total Kedatangan  322  69% █████████░  │  │
│  ✅ 467           │  │ Penggunaan Truk     0   0% ░░░░░░░░░░ │  │
│  Sudah            │  │ Total Pengiriman  266  57% ████████░░  │  │
│  Konfirmasi       │  │ Kedatangan Tepat  193  60% ████████░░  │  │
│                   │  └─────────────────────────────────────────┘  │
│  📍 145           │                                               │
│  Belum Datang     │  🔍 [Search: ID, Driver, No Pol, No Telp]    │
│                   │  [Filter 🔽]                                  │
│  🏁 322           │                                               │
│  Sudah Datang     │  ┌─────────────────────────────────────────┐  │
│                   │  │ Order list table...                      │  │
│                   │  │                                          │  │
│                   │  └─────────────────────────────────────────┘  │
└───────────────────┴───────────────────────────────────────────────┘
```

### shadcn/ui Components Used
- `Card` — KPI stat cards and performance cards
- `Progress` — performance percentage bars
- `Tabs` — switch between table/map view
- `DateRangePicker` — date filter
- `Input` — search bar
- `Badge` — status badges (colored by delivery state)
- `Popover` — map marker popups

---

## 6. API Endpoints

```
GET  /api/dashboard/stats          — KPI cards + performance metrics
GET  /api/dashboard/order-summary  — Left panel order status counts
GET  /api/tracking                 — Tracking table data (paginated)
GET  /api/tracking/export/csv      — CSV export
GET  /api/tracking/map-data        — Simplified lat/lng + status for map markers
WS   /ws/tracking                  — Live status change stream
```

---

## 7. Deliverables Checklist

- [ ] Dashboard page with KPI cards (total, cancelled, unconfirmed, confirmed, not arrived, arrived)
- [ ] Monthly stats cards (orders, on-time, late, cancelled)
- [ ] Performance bars (confirmation rate, arrival rate, truck utilization, delivery rate, on-time rate)
- [ ] Tracking table with server-side pagination, sorting, filtering
- [ ] Search by order ID, driver name, vehicle plate, phone number
- [ ] Date range filter and company filter
- [ ] CSV export functionality
- [ ] WebSocket integration for live status updates
- [ ] OpenLayers map view with truck markers, color-coded by status
- [ ] Marker clustering for zoomed-out views
- [ ] Marker click popup with trip details
- [ ] Redis caching for dashboard stats (60s TTL)
- [ ] MapProvider abstraction layer (OpenLayers default, swappable)
