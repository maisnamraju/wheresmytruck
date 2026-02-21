# Phase 1 - Foundation

## Goal
Set up the project skeleton, auth system, master data CRUD, and the base web shell that all subsequent phases build on.

## Duration: Weeks 1-3

---

## 1. Project Scaffolding

### Monorepo Setup (Bun Workspaces)
```
frisianflag/
├── apps/
│   ├── web/                    # React + Vite
│   │   ├── src/
│   │   │   ├── components/     # shadcn/ui components
│   │   │   ├── layouts/        # AppLayout (sidebar + topbar)
│   │   │   ├── pages/          # Route pages
│   │   │   ├── lib/            # Map provider, API client, utils
│   │   │   ├── hooks/          # Custom React hooks
│   │   │   ├── stores/         # Zustand stores
│   │   │   └── main.tsx
│   │   ├── index.html
│   │   ├── tailwind.config.ts
│   │   ├── tsconfig.json
│   │   └── vite.config.ts
│   └── api/                    # Elysia backend
│       ├── src/
│       │   ├── routes/         # Elysia route modules
│       │   ├── middleware/     # Auth, RBAC, logging
│       │   ├── services/       # Business logic
│       │   └── index.ts        # Elysia app entry
│       ├── tsconfig.json
│       └── package.json
├── packages/
│   ├── db/
│   │   ├── src/
│   │   │   ├── schema/         # Drizzle table definitions
│   │   │   ├── migrations/     # Generated SQL migrations
│   │   │   ├── seed.ts         # Test data seeder
│   │   │   └── index.ts        # Drizzle client export
│   │   └── drizzle.config.ts
│   ├── shared/
│   │   ├── src/
│   │   │   ├── types/          # Shared TypeScript types
│   │   │   ├── schemas/        # Zod validation schemas
│   │   │   ├── constants.ts    # Enums, status codes
│   │   │   └── index.ts
│   │   └── package.json
│   └── s3/
│       ├── src/
│       │   ├── client.ts       # S3 client configured for Garage
│       │   ├── upload.ts       # Pre-signed URL generation
│       │   └── index.ts
│       └── package.json
├── docker-compose.yml
├── bunfig.toml
└── package.json
```

### docker-compose.yml Services
```yaml
services:
  postgres:
    image: postgres:16-alpine
    ports: ["5432:5432"]
    environment:
      POSTGRES_DB: wmt
      POSTGRES_USER: wmt
      POSTGRES_PASSWORD: wmt_dev
    volumes:
      - pg_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

  garage:
    image: dxflrs/garage:v1.0.1
    ports:
      - "3900:3900"   # S3 API
      - "3902:3902"   # Admin API
    volumes:
      - garage_data:/var/lib/garage/data
      - garage_meta:/var/lib/garage/meta
      - ./garage.toml:/etc/garage.toml
```

---

## 2. Database Schema (Drizzle ORM)

### Core Tables for Phase 1

```typescript
// packages/db/src/schema/organizations.ts
export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  type: varchar('type', { length: 50 }).notNull(), // 'shipper' | 'transporter'
  code: varchar('code', { length: 50 }).unique(),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// packages/db/src/schema/users.ts
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).notNull(),
    // 'ffi_admin' | 'ffi_planner' | 'vendor_planner' | 'driver' | 'krani'
  organizationId: uuid('organization_id').references(() => organizations.id),
  phone: varchar('phone', { length: 20 }),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// packages/db/src/schema/vehicles.ts
export const vehicles = pgTable('vehicles', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').references(() => organizations.id).notNull(),
  plateNumber: varchar('plate_number', { length: 20 }).unique().notNull(),
  type: varchar('type', { length: 100 }),       // 'Built Up (BUP)', 'Container', etc.
  capacityCbm: decimal('capacity_cbm', { precision: 10, scale: 2 }),
  capacityKg: decimal('capacity_kg', { precision: 10, scale: 2 }),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// packages/db/src/schema/distributors.ts
export const distributors = pgTable('distributors', {
  id: uuid('id').primaryKey().defaultRandom(),
  distributorCode: varchar('distributor_code', { length: 50 }).unique().notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  city: varchar('city', { length: 100 }),
  province: varchar('province', { length: 100 }),
  latitude: decimal('latitude', { precision: 10, scale: 7 }),
  longitude: decimal('longitude', { precision: 10, scale: 7 }),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// packages/db/src/schema/plants.ts
export const plants = pgTable('plants', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 50 }).unique().notNull(),
  name: varchar('name', { length: 255 }).notNull(), // e.g., 'FFI Cikarang MDC'
  city: varchar('city', { length: 100 }),
  latitude: decimal('latitude', { precision: 10, scale: 7 }),
  longitude: decimal('longitude', { precision: 10, scale: 7 }),
  createdAt: timestamp('created_at').defaultNow(),
});
```

### Indexes
```typescript
// Performance indexes for common queries
export const usersOrgIdx = index('users_org_idx').on(users.organizationId);
export const vehiclesOrgIdx = index('vehicles_org_idx').on(vehicles.organizationId);
export const distributorsCityIdx = index('distributors_city_idx').on(distributors.city);
```

---

## 3. Authentication & Authorization

### Auth Flow
```
Login → POST /api/auth/login { email, password }
       ← { accessToken (15min JWT), refreshToken (7d, httpOnly cookie) }

Protected routes → Authorization: Bearer <accessToken>
Token refresh  → POST /api/auth/refresh (reads httpOnly cookie)
```

### RBAC Middleware
```typescript
// Role hierarchy and permissions
const permissions = {
  'ffi_admin':      ['*'],  // Full access
  'ffi_planner':    ['allocation:read', 'allocation:write', 'tracking:read', 'orders:read'],
  'vendor_planner': ['confirmation:read', 'confirmation:write', 'allocation:read', 'tracking:read'],
  'driver':         ['delivery_status:write', 'pod:write', 'tracking:read'],
  'krani':          ['delivery_status:write', 'tracking:read'],
} as const;
```

### Elysia Auth Plugin
```typescript
// apps/api/src/middleware/auth.ts
export const authPlugin = new Elysia({ name: 'auth' })
  .derive({ as: 'global' }, async ({ headers, jwt }) => {
    const token = headers.authorization?.replace('Bearer ', '');
    if (!token) throw new UnauthorizedError();
    const payload = await jwt.verify(token);
    return { user: payload };
  });

export const requireRole = (...roles: UserRole[]) =>
  new Elysia().derive(({ user }) => {
    if (!roles.includes(user.role)) throw new ForbiddenError();
    return {};
  });
```

---

## 4. API Route Structure

```
POST   /api/auth/login
POST   /api/auth/refresh
POST   /api/auth/logout

GET    /api/organizations
POST   /api/organizations
GET    /api/organizations/:id
PATCH  /api/organizations/:id

GET    /api/users
POST   /api/users
GET    /api/users/:id
PATCH  /api/users/:id
DELETE /api/users/:id          (soft delete: isActive=false)

GET    /api/vehicles
POST   /api/vehicles
GET    /api/vehicles/:id
PATCH  /api/vehicles/:id

GET    /api/distributors
POST   /api/distributors
GET    /api/distributors/:id
PATCH  /api/distributors/:id

GET    /api/plants
POST   /api/plants
GET    /api/plants/:id
PATCH  /api/plants/:id
```

All list endpoints support:
- `?page=1&limit=20` — pagination
- `?search=keyword` — text search on name/code fields
- `?sort=name&order=asc` — sorting
- `?isActive=true` — filtering

---

## 5. Garage (S3) Setup

### Bucket Structure
```
pod-documents/       # Signed DO pages from POD submission
  └── {orgId}/{doNumber}/{timestamp}.jpg

truck-photos/        # Front-facing truck photos at MDC entrance
  └── {orgId}/{vehiclePlate}/{timestamp}.jpg

driver-docs/         # KTP, SIM, STNK, KIR scans
  └── {driverId}/{docType}.jpg

exports/             # Generated CSV exports (TTL: 24h)
  └── {userId}/{exportType}_{timestamp}.csv
```

### Pre-signed Upload Flow
```
1. Frontend → POST /api/uploads/presign { bucket, key, contentType }
2. Backend generates pre-signed PUT URL (valid 15 min)
3. Frontend uploads directly to Garage via pre-signed URL
4. Frontend confirms → PATCH /api/{resource} with the final S3 key
```

---

## 6. Frontend Shell

### Layout Structure
```
┌──────────────────────────────────────────────────────┐
│  Topbar: Logo | Search | Language Toggle | User Menu │
├────────────┬─────────────────────────────────────────┤
│            │                                         │
│  Sidebar   │           Main Content Area             │
│            │                                         │
│  Dashboard │   (Breadcrumb navigation)               │
│  ───────── │                                         │
│  Pengiriman│   Page content renders here             │
│    Darat   │                                         │
│    Laut    │                                         │
│    Udara   │                                         │
│  ───────── │                                         │
│  Pesanan   │                                         │
│    Darat   │                                         │
│    Laut    │                                         │
│    Udara   │                                         │
│  ───────── │                                         │
│  Perencanaan                                         │
│  Operasional                                         │
│  ───────── │                                         │
│  Master    │                                         │
│  Data      │                                         │
│            │                                         │
└────────────┴─────────────────────────────────────────┘
```

### shadcn/ui Components Used in Phase 1
- `Sidebar` — collapsible navigation (matches Mostrans left panel)
- `Table` — master data listings with sort/filter/pagination
- `Dialog` — create/edit forms in modals
- `Form` / `Input` / `Select` — form fields
- `Button`, `Badge`, `Avatar` — common UI primitives
- `Breadcrumb` — page navigation trail
- `DropdownMenu` — user profile menu, actions menu
- `Toast` — success/error notifications
- `Command` — search palette (Cmd+K)

### Pages Built in Phase 1
```
/login                     — Login page
/dashboard                 — Empty shell (populated in Phase 4)
/master/organizations      — Organization list + CRUD
/master/users              — User list + CRUD (role assignment)
/master/vehicles           — Vehicle list + CRUD
/master/distributors       — Distributor list + CRUD
/master/plants             — Plant/warehouse list + CRUD
```

---

## 7. Deliverables Checklist

- [ ] Bun workspace with apps/web, apps/api, packages/db, packages/shared, packages/s3
- [ ] docker-compose.yml running PostgreSQL, Redis, Garage
- [ ] Drizzle schema for organizations, users, vehicles, distributors, plants
- [ ] Initial migration + seed script with test data
- [ ] Elysia API with JWT auth + RBAC middleware
- [ ] CRUD endpoints for all 5 master data entities
- [ ] React app with sidebar layout, routing, and auth context
- [ ] Master data pages with tables, create/edit dialogs, search, pagination
- [ ] Garage S3 client wrapper with pre-signed upload support
- [ ] Environment config (.env.example with all required vars)
