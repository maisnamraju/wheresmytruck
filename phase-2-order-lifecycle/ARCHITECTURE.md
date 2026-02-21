# Phase 2 - Order Lifecycle (Allocation + Confirmation)

## Goal
Implement the allocation pipeline (FFI assigns orders to vendors) and the confirmation workflow (vendors accept/reject and provide vehicle + ETA details).

## Duration: Weeks 4-6

## Depends On: Phase 1 (auth, master data, project skeleton)

---

## 1. Database Schema Additions

```typescript
// packages/db/src/schema/delivery-orders.ts
export const deliveryOrders = pgTable('delivery_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  doNumber: varchar('do_number', { length: 50 }).unique().notNull(),
  category: varchar('category', { length: 20 }).notNull(),
    // 'GT_LAND' | 'GT_SEA' | 'MT' | 'STO'
  plantId: uuid('plant_id').references(() => plants.id).notNull(),
  distributorId: uuid('distributor_id').references(() => distributors.id).notNull(),
  incoterms: varchar('incoterms', { length: 100 }),
  volumeCbm: decimal('volume_cbm', { precision: 10, scale: 4 }),
  weightKg: decimal('weight_kg', { precision: 10, scale: 4 }),
  pieceCount: integer('piece_count'),
  shipToParty: varchar('ship_to_party', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// packages/db/src/schema/allocations.ts
export const allocations = pgTable('allocations', {
  id: uuid('id').primaryKey().defaultRandom(),
  deliveryOrderId: uuid('delivery_order_id').references(() => deliveryOrders.id).notNull(),
  transporterOrgId: uuid('transporter_org_id').references(() => organizations.id).notNull(),
  allocationDate: date('allocation_date').notNull(),
  allocationBatch: varchar('allocation_batch', { length: 20 }).notNull(),
    // 'morning' (10:00) | 'evening' (18:00)
  status: varchar('status', { length: 30 }).notNull().default('pending'),
    // 'pending' | 'confirmed' | 'not_confirmed' | 'expired'
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// packages/db/src/schema/confirmations.ts
export const confirmations = pgTable('confirmations', {
  id: uuid('id').primaryKey().defaultRandom(),
  allocationId: uuid('allocation_id').references(() => allocations.id).notNull().unique(),
  confirmedBy: uuid('confirmed_by').references(() => users.id).notNull(),
  status: varchar('status', { length: 20 }).notNull(),
    // 'confirmed' | 'not_confirmed'
  vehicleId: uuid('vehicle_id').references(() => vehicles.id),
  vehiclePlate: varchar('vehicle_plate', { length: 20 }),
  pickupDate: date('pickup_date'),
  pickupTime: time('pickup_time'),
  etaMdc: timestamp('eta_mdc'),               // ETA at MDC Cikarang
  exception: boolean('exception').default(false), // "Ya" / "Tidak" from the app
  // Sea freight specific
  closingDate: date('closing_date'),
  etdVessel: date('etd_vessel'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// packages/db/src/schema/trips.ts
export const trips = pgTable('trips', {
  id: uuid('id').primaryKey().defaultRandom(),
  tripCode: varchar('trip_code', { length: 50 }).unique().notNull(),
    // Auto-generated: TRIP-{YYYYMMDD}{SEQUENCE}
  transporterOrgId: uuid('transporter_org_id').references(() => organizations.id).notNull(),
  vehicleId: uuid('vehicle_id').references(() => vehicles.id),
  driverId: uuid('driver_id').references(() => users.id),
  driverPhone: varchar('driver_phone', { length: 20 }),
  status: varchar('status', { length: 30 }).notNull().default('planned'),
    // 'planned' | 'in_transit' | 'arrived' | 'completed' | 'cancelled'
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// Junction: a trip can carry multiple DOs
export const tripOrders = pgTable('trip_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  tripId: uuid('trip_id').references(() => trips.id).notNull(),
  deliveryOrderId: uuid('delivery_order_id').references(() => deliveryOrders.id).notNull(),
});
```

---

## 2. Allocation Pipeline

### Import Flow
FFI's upstream ERP (SAP) produces daily allocation files. The system supports two ingestion methods:

#### Method A: CSV Upload (Manual)
```
POST /api/allocations/import
Content-Type: multipart/form-data
Body: { file: allocation.csv, batch: 'morning' | 'evening' }

CSV columns:
DO Number, Category, Plant, Ship-to-party, Distributor, Incoterms,
Volume CBM, Weight KG, Pieces, Transporter Code
```

#### Method B: Scheduled API Pull (Automated)
```
// Cron job at 10:00 and 18:00 WIB
// Pulls from FFI's ERP API endpoint (to be configured)
// Upserts delivery_orders + creates allocation records
```

### Processing Steps
1. Parse CSV / API response
2. Upsert `delivery_orders` (match on DO number)
3. Resolve transporter by code → `organizations.id`
4. Create `allocations` records with status=`pending`
5. Return summary: { created: N, updated: N, errors: [...] }

### Allocation API
```
GET    /api/allocations                — List allocations (filterable by date, vendor, status)
POST   /api/allocations/import         — CSV upload import
GET    /api/allocations/export/csv     — Export current view as CSV ("CSV OS" button)
GET    /api/allocations/:id            — Single allocation detail
```

---

## 3. Confirmation Workflow

### Flow (matches PDF steps 1-6)
```
Vendor Planner opens Confirmation page
  → Selects order category (GT LAND / GT SEA / MT / STO)     [Step 2]
  → Selects distributor, sees filtered DO list                [Step 3]
  → Picks incoterms and DO number                             [Step 4]
  → Clicks Confirm or Not Confirm                             [Step 5]
  → If Confirm: fills vehicle plate, pickup date/time, ETA    [Step 6]
  → If Sea Freight: also fills Closing Date + ETD Vessel
  → Clicks Save
```

### Confirmation API
```
GET    /api/confirmations              — List pending/confirmed orders for current vendor
POST   /api/confirmations              — Submit confirmation
PATCH  /api/confirmations/:id          — Update confirmation details
GET    /api/confirmations/stats        — Summary counts (pending, confirmed, not_confirmed)
```

### Request Body (Confirm)
```typescript
{
  allocationId: string;
  status: 'confirmed' | 'not_confirmed';
  // Required if status === 'confirmed':
  vehiclePlate: string;
  pickupDate: string;      // YYYY-MM-DD
  pickupTime: string;      // HH:mm
  etaMdc: string;          // ISO datetime
  exception: boolean;
  // Sea freight only:
  closingDate?: string;
  etdVessel?: string;
}
```

### Business Rules
- Only `vendor_planner` role can confirm allocations belonging to their organization
- Allocations expire after 24h if not confirmed (cron marks them `expired`)
- A confirmed allocation auto-creates a `trip` if vehicle is assigned
- Multiple DOs to the same distributor + same vehicle = grouped into one trip

---

## 4. Frontend Pages

### Web: Allocation Page (`/allocations`)
```
┌─────────────────────────────────────────────────────────────┐
│  Allocation                                    [CSV OS ↓]   │
├─────────────────────────────────────────────────────────────┤
│  Date: [14/03/2025 - 20/03/2025]  Vendor: [All ▾]          │
├──────┬──────────┬──────────┬───────┬─────┬────────┬────────┤
│  #   │ DO Number│ Plant    │ Dist. │ Cat │ Volume │ Status │
├──────┼──────────┼──────────┼───────┼─────┼────────┼────────┤
│  1   │ 81453... │ Cikarang │ PT Su │ GT  │ 9.91   │ ● Pend │
│  2   │ 81453... │ Cikarang │ Bina  │ MT  │ 4.56   │ ✓ Conf │
│  ... │          │          │       │     │        │        │
└──────┴──────────┴──────────┴───────┴─────┴────────┴────────┘
  Page 1 of 12                             < 1 2 3 ... 12 >
```

- Table uses TanStack Table with server-side pagination
- CSV OS button triggers `/api/allocations/export/csv` download
- Date range picker (shadcn/ui DateRangePicker)
- Vendor filter (only visible to FFI roles; vendor users auto-filtered)

### Web: Confirmation Page (`/confirmations`)
```
┌──────────────────────────────────────────────────────────────┐
│  Order Confirmation                                          │
├──────────────────────────────────────────────────────────────┤
│  Category: [GT LAND] [GT SEA] [MT] [STO]                    │
│  Distributor: [Select... ▾]   Date: [22/08/2025]            │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌─ DO: 814536650 ──────────────────────────────────────┐   │
│  │  Distributor: PT. Sumil    Incoterms: Jakarta        │   │
│  │  Status: [✅ Confirm] [❌ Not Confirm]                │   │
│  │                                                       │   │
│  │  Vehicle Plate: [B 9902 TXT    ]                     │   │
│  │  Pickup Date:   [22/08/2025  📅]                     │   │
│  │  Pickup Time:   [12:30       🕐]                     │   │
│  │  ETA MDC:       [23/08/2025 06:00]                   │   │
│  │  Exception:     [Ya] [Tidak]                         │   │
│  │                                                       │   │
│  │              [Cancel]  [Save]                         │   │
│  └───────────────────────────────────────────────────────┘   │
│                                                              │
│  ┌─ DO: 814536641 ──────────────────────────────────────┐   │
│  │  ...                                                  │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

- Category toggles (shadcn/ui ToggleGroup) filter the DO list
- Each DO card is expandable with confirmation form
- Sea Freight variant shows additional Closing Date + ETD fields
- Save triggers POST /api/confirmations

---

## 5. Shared Types (Zod Schemas)

```typescript
// packages/shared/src/schemas/allocation.ts
export const AllocationStatusEnum = z.enum([
  'pending', 'confirmed', 'not_confirmed', 'expired'
]);

export const OrderCategoryEnum = z.enum([
  'GT_LAND', 'GT_SEA', 'MT', 'STO'
]);

export const ConfirmationCreateSchema = z.object({
  allocationId: z.string().uuid(),
  status: z.enum(['confirmed', 'not_confirmed']),
  vehiclePlate: z.string().min(4).optional(),
  pickupDate: z.string().date().optional(),
  pickupTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  etaMdc: z.string().datetime().optional(),
  exception: z.boolean().optional(),
  closingDate: z.string().date().optional(),
  etdVessel: z.string().date().optional(),
}).refine(data => {
  if (data.status === 'confirmed') {
    return data.vehiclePlate && data.pickupDate && data.pickupTime;
  }
  return true;
}, { message: 'Vehicle, pickup date and time required when confirming' });
```

---

## 6. Deliverables Checklist

- [ ] delivery_orders, allocations, confirmations, trips, trip_orders tables + migrations
- [ ] CSV import endpoint with validation and error reporting
- [ ] Allocation list page with date range filter, vendor filter, CSV export
- [ ] Confirmation page with category toggle, DO card list, confirm/reject flow
- [ ] Sea freight variant with Closing Date + ETD Vessel
- [ ] Auto-trip creation on confirmation
- [ ] Allocation expiry cron job (24h timeout)
- [ ] Zod validation schemas shared between frontend and backend
