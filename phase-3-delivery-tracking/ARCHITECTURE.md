# Phase 3 - Delivery Tracking (5-Step Status Machine)

## Goal
Implement the delivery status pipeline that tracks truck movement from MDC entrance through unloading at destination. This is the core field-operations module used by drivers and krani.

## Duration: Weeks 7-9

## Depends On: Phase 2 (orders, allocations, confirmations, trips)

---

## 1. Delivery Status State Machine

```
                    ┌─────────────┐
                    │   PLANNED   │  (Trip created from confirmation)
                    └──────┬──────┘
                           │ Driver checks in at MDC gate
                           ▼
                    ┌─────────────┐
                    │ ENTRANCE_MDC│  Truck arrives, weighing starts
                    └──────┬──────┘  Data: DO#, vehicle verified, driver docs, truck photo
                           │
                           ▼
                   ┌───────────────┐
                   │STUFFING_START │  Truck at loading dock
                   └───────┬───────┘
                           │
                           ▼
                  ┌─────────────────┐
                  │ STUFFING_FINISH │  Loading complete, leaves dock
                  └────────┬────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │  EXIT_MDC   │  Truck exits warehouse with docs
                    └──────┬──────┘  Data: volume, vehicle#, driver phone, EXIT status
                           │
                           ▼
                ┌───────────────────┐
                │ARRIVAL_DESTINATION│  Truck arrives at distributor
                └────────┬──────────┘
                         │
                         ▼
                   ┌─────────────┐
                   │  UNLOADING  │  Goods being unloaded
                   └──────┬──────┘
                          │
                          ▼
                   ┌─────────────┐
                   │  COMPLETED  │  Delivery finished
                   └─────────────┘
```

### Rules
- Steps MUST be sequential — cannot skip a step
- Each step records timestamp automatically
- `STUFFING` has two sub-steps: START and FINISH (two separate button presses)
- `ENTRANCE_MDC` requires document checklist + truck photo upload
- `EXIT_MDC` requires driver phone number

---

## 2. Database Schema

```typescript
// packages/db/src/schema/delivery-statuses.ts
export const deliveryStatuses = pgTable('delivery_statuses', {
  id: uuid('id').primaryKey().defaultRandom(),
  tripId: uuid('trip_id').references(() => trips.id).notNull(),
  deliveryOrderId: uuid('delivery_order_id').references(() => deliveryOrders.id).notNull(),

  // State machine
  currentStatus: varchar('current_status', { length: 30 }).notNull().default('planned'),

  // Entrance MDC
  entranceMdcAt: timestamp('entrance_mdc_at'),
  entranceMdcBy: uuid('entrance_mdc_by').references(() => users.id),
  vehiclePlateVerified: varchar('vehicle_plate_verified', { length: 20 }),
  driverPhone: varchar('driver_phone', { length: 20 }),
  hasKtp: boolean('has_ktp'),
  hasSim: boolean('has_sim'),
  hasStnk: boolean('has_stnk'),
  hasKir: boolean('has_kir'),
  truckPhotoKey: varchar('truck_photo_key', { length: 500 }),  // S3 key in Garage

  // Stuffing
  stuffingStartAt: timestamp('stuffing_start_at'),
  stuffingStartBy: uuid('stuffing_start_by').references(() => users.id),
  stuffingFinishAt: timestamp('stuffing_finish_at'),
  stuffingFinishBy: uuid('stuffing_finish_by').references(() => users.id),

  // Exit MDC
  exitMdcAt: timestamp('exit_mdc_at'),
  exitMdcBy: uuid('exit_mdc_by').references(() => users.id),
  exitVolume: decimal('exit_volume', { precision: 10, scale: 2 }),
  exitVehicleNo: varchar('exit_vehicle_no', { length: 20 }),
  exitDriverPhone: varchar('exit_driver_phone', { length: 20 }),

  // Arrival at destination
  arrivalAt: timestamp('arrival_at'),
  arrivalBy: uuid('arrival_by').references(() => users.id),

  // Unloading
  unloadingStartAt: timestamp('unloading_start_at'),
  unloadingFinishAt: timestamp('unloading_finish_at'),
  unloadingBy: uuid('unloading_by').references(() => users.id),

  // Completion
  completedAt: timestamp('completed_at'),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Audit trail for every status change
export const deliveryStatusLogs = pgTable('delivery_status_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  deliveryStatusId: uuid('delivery_status_id').references(() => deliveryStatuses.id).notNull(),
  fromStatus: varchar('from_status', { length: 30 }),
  toStatus: varchar('to_status', { length: 30 }).notNull(),
  changedBy: uuid('changed_by').references(() => users.id).notNull(),
  metadata: jsonb('metadata'),  // Any additional data submitted with the change
  createdAt: timestamp('created_at').defaultNow(),
});
```

---

## 3. API Endpoints

```
GET    /api/delivery-status                      — List all delivery statuses (with filters)
GET    /api/delivery-status/:tripId              — Get status for a specific trip
POST   /api/delivery-status/:tripId/entrance     — Record MDC entrance
POST   /api/delivery-status/:tripId/stuffing     — Record stuffing start or finish
POST   /api/delivery-status/:tripId/exit         — Record MDC exit
POST   /api/delivery-status/:tripId/arrival      — Record arrival at destination
POST   /api/delivery-status/:tripId/unloading    — Record unloading start/finish
```

### Entrance MDC Request
```typescript
// POST /api/delivery-status/:tripId/entrance
{
  deliveryOrderIds: string[];        // Which DOs on this trip
  vehiclePlateVerified: string;      // Confirmed plate number
  driverPhone: string;
  hasKtp: boolean;
  hasSim: boolean;
  hasStnk: boolean;
  hasKir: boolean;
  truckPhotoKey: string;             // S3 key from pre-signed upload
}
```

### Stuffing Request
```typescript
// POST /api/delivery-status/:tripId/stuffing
{
  deliveryOrderId: string;
  action: 'start' | 'finish';       // Two separate button presses
}
```

### Exit MDC Request
```typescript
// POST /api/delivery-status/:tripId/exit
{
  deliveryOrderId: string;
  volume: number;
  vehicleNo: string;
  driverPhone: string;
}
```

### State Transition Validation
```typescript
// apps/api/src/services/delivery-status.service.ts
const VALID_TRANSITIONS: Record<string, string[]> = {
  'planned':             ['entrance_mdc'],
  'entrance_mdc':        ['stuffing_start'],
  'stuffing_start':      ['stuffing_finish'],
  'stuffing_finish':     ['exit_mdc'],
  'exit_mdc':            ['arrival_destination'],
  'arrival_destination': ['unloading_start'],
  'unloading_start':     ['unloading_finish'],
  'unloading_finish':    ['completed'],
};

function validateTransition(current: string, next: string): boolean {
  return VALID_TRANSITIONS[current]?.includes(next) ?? false;
}
```

---

## 4. Frontend Pages

### Web: Delivery Status Page (`/delivery-status`)
```
┌──────────────────────────────────────────────────────────────┐
│  Delivery Status                                             │
├──────────────────────────────────────────────────────────────┤
│  Category: [GT LAND] [GT SEA] [MT] [STO]                    │
│                                                              │
│  ┌─ Entrance MDC ─┐  ┌─ Stuffing ─────┐  ┌─ Exit MDC ──┐   │
│  │  🚛  (icon)     │  │  📦  (icon)    │  │  🚪 (icon)  │   │
│  │  Active: 12     │  │  Active: 5     │  │  Active: 3   │   │
│  │  [checkmark]    │  │  [gear][check] │  │  [arrow]     │   │
│  └─────────────────┘  └────────────────┘  └──────────────┘   │
│                                                              │
│  ┌───────────────────────────────────────────────────────┐   │
│  │ Trip: TRIP-20250822001                                │   │
│  │ DO: 814536774, 814534872  │  Vehicle: B9902TXT       │   │
│  │ Driver Phone: 082328...   │  Distributor: Makmur Maju│   │
│  │                                                       │   │
│  │ Status: [● Entrance] → [○ Stuffing] → [○ Exit]       │   │
│  │                    → [○ Arrival] → [○ Unloading]      │   │
│  │                                                       │   │
│  │ Documents: KTP ✅  SIM ✅  STNK ✅  KIR ❌            │   │
│  │ Truck Photo: [🖼 View]                                │   │
│  │                                                       │   │
│  │ Actions: [Record Stuffing Start →]                    │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

### Entrance MDC Form (Dialog/Sheet)
```
┌──────────────────────────────────────┐
│  Entrance MDC                        │
│                                      │
│  Delivery Number*                    │
│  [814536774, 814534872, 814539393]   │
│                                      │
│  Vehicle No*        [B9902TXT     ]  │
│  Driver Phone*      [             ]  │
│                                      │
│  Status: [→) IN]                     │
│                                      │
│  ── Document Check ──                │
│  KTP*    [Ada ●] [Tidak Ada ○]       │
│  SIM*    [Ada ●] [Tidak Ada ○]       │
│  STNK*   [Ada ●] [Tidak Ada ○]      │
│  KIR*    [Ada ●] [Tidak Ada ○]       │
│                                      │
│  Truck Photo*                        │
│  [📷 Upload Photo]                   │
│  (Front view, plate visible)         │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

### Stuffing Process Form
```
┌──────────────────────────────────────┐
│  Stuffing Process                    │
│                                      │
│  DO: 814536774                       │
│  Distributor: Makmur Maju Mandiri    │
│  Incoterms: Jakarta                  │
│  Vehicle No: D 9020 AG               │
│                                      │
│  Status: [🔄 Start]                  │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

### Exit MDC Form
```
┌──────────────────────────────────────┐
│  Exit MDC                            │
│                                      │
│  DO: 814536774                       │
│  Volume:        [12              ]   │
│  Vehicle No*:   [D 9689 AC      ]   │
│  Driver Phone*: [082328119628   ]    │
│                                      │
│  Status: [EXIT]                      │
│                                      │
│  [Cancel]              [Save]        │
└──────────────────────────────────────┘
```

---

## 5. Photo Upload Flow (Garage S3)

### Truck Photo at Entrance MDC
```
1. User taps "Upload Photo" → opens camera/file picker
2. Frontend: POST /api/uploads/presign
   { bucket: 'truck-photos', contentType: 'image/jpeg' }
3. Backend returns: { url: 'https://garage:3900/truck-photos/...', key: '...' }
4. Frontend uploads JPEG directly to Garage via PUT to pre-signed URL
5. On success, frontend includes the S3 key in the entrance MDC POST body
6. Backend stores key in delivery_statuses.truck_photo_key
```

### Image Constraints
- Max file size: 5MB
- Accepted types: JPEG, PNG
- Backend validates content-type header matches actual file

---

## 6. Real-time Status Updates (Redis Pub/Sub)

Every status change publishes to Redis:
```typescript
// On any status transition
await redis.publish('delivery:status_changed', JSON.stringify({
  tripId,
  deliveryOrderId,
  fromStatus,
  toStatus,
  timestamp: new Date().toISOString(),
  changedBy: userId,
}));
```
This is consumed by Phase 4's WebSocket layer for live dashboard updates.

---

## 7. Deliverables Checklist

- [ ] delivery_statuses + delivery_status_logs tables and migrations
- [ ] State machine service with strict transition validation
- [ ] 5 status update endpoints (entrance, stuffing, exit, arrival, unloading)
- [ ] Audit log written on every status change
- [ ] Truck photo upload flow via Garage pre-signed URLs
- [ ] Document checklist (KTP/SIM/STNK/KIR) with boolean toggles
- [ ] Web UI: delivery status list with trip cards and progress indicators
- [ ] Web UI: entrance MDC form with DO multi-select, doc checklist, photo upload
- [ ] Web UI: stuffing form with START/FINISH toggle
- [ ] Web UI: exit MDC form with volume, vehicle, phone
- [ ] Redis pub/sub for status change events
- [ ] E2E flow test: planned → entrance → stuffing start → stuffing finish → exit → arrival → unloading → completed
