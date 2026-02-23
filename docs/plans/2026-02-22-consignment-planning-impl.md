# Consignment Planning Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add consignment planning with bin-packing vehicle optimization to the Perencanaan page, allowing planners to select milk box SKUs, calculate optimal vehicle combinations, and generate transport orders.

**Architecture:** 4 new DB tables (products, vehicle_types, consignment_plans, consignment_plan_items) + 14 API endpoints + Konsinyasi tab in Perencanaan + 2 master data pages. Server-side bin-packing optimization returns top-3 minimum-cost vehicle combinations.

**Tech Stack:** Drizzle ORM (PostgreSQL), Elysia API, React + TanStack Query + shadcn/ui, TypeScript throughout.

**Design doc:** `docs/plans/2026-02-22-consignment-planning-design.md`

---

## Task 1: Add Product Category and Consignment Status Constants

**Files:**
- Modify: `packages/shared/src/constants.ts`

**Step 1: Add constants to the shared constants file**

Add at the end of `packages/shared/src/constants.ts`:

```ts
export const ProductCategory = {
  UHT_MILK: 'uht_milk',
  CONDENSED_MILK: 'condensed_milk',
  POWDERED_MILK: 'powdered_milk',
  GROWING_UP_MILK: 'growing_up_milk',
  MATERNAL_MILK: 'maternal_milk',
} as const;
export type ProductCategory = (typeof ProductCategory)[keyof typeof ProductCategory];

export const ConsignmentPlanStatus = {
  DRAFT: 'draft',
  CONFIRMED: 'confirmed',
  ORDERED: 'ordered',
} as const;
export type ConsignmentPlanStatus = (typeof ConsignmentPlanStatus)[keyof typeof ConsignmentPlanStatus];

export const LOADING_EFFICIENCY_FACTOR = 0.85;
```

**Step 2: Export new constants from shared barrel**

Add to `packages/shared/src/index.ts` in the constants export block:

```ts
  ProductCategory,
  ConsignmentPlanStatus,
  LOADING_EFFICIENCY_FACTOR,
```

**Step 3: Verify build**

Run: `cd /Users/rajusingh/personal/frisianflag && bun run --filter @wmt/shared build` (or just verify no TS errors)

**Step 4: Commit**

```bash
git add packages/shared/src/constants.ts packages/shared/src/index.ts
git commit -m "feat: add ProductCategory and ConsignmentPlanStatus constants"
```

---

## Task 2: Create Products DB Schema

**Files:**
- Create: `packages/db/src/schema/products.ts`
- Modify: `packages/db/src/schema/index.ts`

**Step 1: Create the products schema file**

Create `packages/db/src/schema/products.ts`:

```ts
import { pgTable, uuid, varchar, boolean, timestamp, numeric, integer, index } from 'drizzle-orm/pg-core';

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sku: varchar('sku', { length: 50 }).unique().notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    category: varchar('category', { length: 30 }).notNull(),
    unitSize: varchar('unit_size', { length: 50 }).notNull(),
    unitsPerCase: integer('units_per_case').notNull(),
    caseLengthCm: numeric('case_length_cm', { precision: 10, scale: 2 }).notNull(),
    caseWidthCm: numeric('case_width_cm', { precision: 10, scale: 2 }).notNull(),
    caseHeightCm: numeric('case_height_cm', { precision: 10, scale: 2 }).notNull(),
    caseWeightKg: numeric('case_weight_kg', { precision: 10, scale: 2 }).notNull(),
    caseVolumeCbm: numeric('case_volume_cbm', { precision: 10, scale: 6 }).notNull(),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('products_category_idx').on(table.category),
    index('products_sku_idx').on(table.sku),
  ],
);
```

**Step 2: Export from schema index**

Add to `packages/db/src/schema/index.ts`:

```ts
export { products } from './products';
```

**Step 3: Commit**

```bash
git add packages/db/src/schema/products.ts packages/db/src/schema/index.ts
git commit -m "feat: add products database schema"
```

---

## Task 3: Create Vehicle Types DB Schema

**Files:**
- Create: `packages/db/src/schema/vehicle-types.ts`
- Modify: `packages/db/src/schema/index.ts`

**Step 1: Create the vehicle types schema file**

Create `packages/db/src/schema/vehicle-types.ts`:

```ts
import { pgTable, uuid, varchar, boolean, timestamp, numeric, integer, index, text } from 'drizzle-orm/pg-core';

export const vehicleTypes = pgTable(
  'vehicle_types',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 30 }).unique().notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    capacityKg: integer('capacity_kg').notNull(),
    capacityCbm: numeric('capacity_cbm', { precision: 10, scale: 2 }).notNull(),
    lengthM: numeric('length_m', { precision: 10, scale: 2 }).notNull(),
    widthM: numeric('width_m', { precision: 10, scale: 2 }).notNull(),
    heightM: numeric('height_m', { precision: 10, scale: 2 }).notNull(),
    costPerTripIdr: integer('cost_per_trip_idr').notNull(),
    axles: integer('axles').notNull(),
    wheels: integer('wheels').notNull(),
    suitableFor: text('suitable_for').array().notNull(),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('vehicle_types_code_idx').on(table.code),
  ],
);
```

**Step 2: Export from schema index**

Add to `packages/db/src/schema/index.ts`:

```ts
export { vehicleTypes } from './vehicle-types';
```

**Step 3: Commit**

```bash
git add packages/db/src/schema/vehicle-types.ts packages/db/src/schema/index.ts
git commit -m "feat: add vehicle_types database schema"
```

---

## Task 4: Create Consignment Plans & Items DB Schema

**Files:**
- Create: `packages/db/src/schema/consignment-plans.ts`
- Modify: `packages/db/src/schema/index.ts`

**Step 1: Create the consignment plans schema file**

Create `packages/db/src/schema/consignment-plans.ts`:

```ts
import { pgTable, uuid, varchar, timestamp, numeric, integer, index, jsonb } from 'drizzle-orm/pg-core';
import { plants } from './plants';
import { distributors } from './distributors';
import { users } from './users';
import { products } from './products';

export const consignmentPlans = pgTable(
  'consignment_plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planCode: varchar('plan_code', { length: 50 }).unique().notNull(),
    plantId: uuid('plant_id')
      .references(() => plants.id)
      .notNull(),
    distributorId: uuid('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    category: varchar('category', { length: 20 }).notNull(),
    totalWeightKg: numeric('total_weight_kg', { precision: 12, scale: 4 }).notNull(),
    totalVolumeCbm: numeric('total_volume_cbm', { precision: 12, scale: 6 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    optimizationResult: jsonb('optimization_result'),
    createdBy: uuid('created_by')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('consignment_plans_status_idx').on(table.status),
    index('consignment_plans_plant_id_idx').on(table.plantId),
    index('consignment_plans_distributor_id_idx').on(table.distributorId),
    index('consignment_plans_created_by_idx').on(table.createdBy),
  ],
);

export const consignmentPlanItems = pgTable(
  'consignment_plan_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    consignmentPlanId: uuid('consignment_plan_id')
      .references(() => consignmentPlans.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id)
      .notNull(),
    caseQuantity: integer('case_quantity').notNull(),
    totalWeightKg: numeric('total_weight_kg', { precision: 12, scale: 4 }).notNull(),
    totalVolumeCbm: numeric('total_volume_cbm', { precision: 12, scale: 6 }).notNull(),
  },
  (table) => [
    index('consignment_plan_items_plan_id_idx').on(table.consignmentPlanId),
    index('consignment_plan_items_product_id_idx').on(table.productId),
  ],
);
```

**Step 2: Export from schema index**

Add to `packages/db/src/schema/index.ts`:

```ts
export { consignmentPlans, consignmentPlanItems } from './consignment-plans';
```

**Step 3: Commit**

```bash
git add packages/db/src/schema/consignment-plans.ts packages/db/src/schema/index.ts
git commit -m "feat: add consignment_plans and consignment_plan_items schemas"
```

---

## Task 5: Generate and Run Migration

**Step 1: Generate the migration**

Run: `cd /Users/rajusingh/personal/frisianflag/packages/db && bunx drizzle-kit generate`

Expected: Creates a new SQL migration file in `packages/db/src/migrations/` with CREATE TABLE statements for `products`, `vehicle_types`, `consignment_plans`, `consignment_plan_items`.

**Step 2: Verify the generated SQL looks correct**

Read the generated migration file and confirm it has all 4 tables with correct columns, FKs, and indexes.

**Step 3: Run the migration**

Run: `cd /Users/rajusingh/personal/frisianflag && bun run db:migrate`

Expected: Migration applies successfully. Tables created in PostgreSQL.

**Step 4: Commit**

```bash
git add packages/db/src/migrations/
git commit -m "feat: add migration for consignment planning tables"
```

---

## Task 6: Add Seed Data for Products and Vehicle Types

**Files:**
- Modify: `packages/db/src/seed.ts`

**Step 1: Add imports at the top of seed.ts**

Add to the existing import from `./schema`:
```ts
import { products, vehicleTypes, consignmentPlans, consignmentPlanItems } from './schema';
```

**Step 2: Add deletion lines at the top of the seed function (before existing deletes, respecting FK order)**

Add these lines at the very beginning of the `seed()` function's deletion block (before `costClaims` delete):

```ts
await db.delete(consignmentPlanItems);
await db.delete(consignmentPlans);
await db.delete(products);
await db.delete(vehicleTypes);
```

**Step 3: Add products seed data**

Add after the plants seeding block:

```ts
// --- Products (Milk Box SKUs) ---
console.log('Seeding products...');
const seededProducts = await db
  .insert(products)
  .values([
    // UHT Milk
    { sku: 'UHT-OMG-115-36', name: 'Frisian Flag Omega 115ml', category: 'uht_milk', unitSize: '115ml', unitsPerCase: 36, caseLengthCm: '38', caseWidthCm: '25', caseHeightCm: '16', caseWeightKg: '5.0', caseVolumeCbm: '0.015200' },
    { sku: 'UHT-OMG-180-36', name: 'Frisian Flag Omega 180ml', category: 'uht_milk', unitSize: '180ml', unitsPerCase: 36, caseLengthCm: '40', caseWidthCm: '27', caseHeightCm: '20', caseWeightKg: '7.5', caseVolumeCbm: '0.021600' },
    { sku: 'UHT-PF-225-36', name: 'Frisian Flag Purefarm 225ml', category: 'uht_milk', unitSize: '225ml', unitsPerCase: 36, caseLengthCm: '42', caseWidthCm: '28', caseHeightCm: '22', caseWeightKg: '9.5', caseVolumeCbm: '0.025872' },
    { sku: 'UHT-PF-946-12', name: 'Frisian Flag Purefarm 946ml', category: 'uht_milk', unitSize: '946ml', unitsPerCase: 12, caseLengthCm: '40', caseWidthCm: '30', caseHeightCm: '22', caseWeightKg: '12.5', caseVolumeCbm: '0.026400' },
    { sku: 'UHT-EN-900-12', name: 'Frisian Flag Energo 900ml', category: 'uht_milk', unitSize: '900ml', unitsPerCase: 12, caseLengthCm: '40', caseWidthCm: '30', caseHeightCm: '22', caseWeightKg: '12.0', caseVolumeCbm: '0.026400' },
    // Condensed Milk
    { sku: 'SCM-CAN-370-48', name: 'Bendera SCM Can 370g', category: 'condensed_milk', unitSize: '370g', unitsPerCase: 48, caseLengthCm: '52', caseWidthCm: '39', caseHeightCm: '18', caseWeightKg: '20.0', caseVolumeCbm: '0.036504' },
    { sku: 'SCM-CAN-490-48', name: 'Bendera SCM Can 490g', category: 'condensed_milk', unitSize: '490g', unitsPerCase: 48, caseLengthCm: '52', caseWidthCm: '39', caseHeightCm: '22', caseWeightKg: '26.0', caseVolumeCbm: '0.044616' },
    { sku: 'SCM-PCH-545-24', name: 'Bendera SCM Pouch 545g', category: 'condensed_milk', unitSize: '545g', unitsPerCase: 24, caseLengthCm: '42', caseWidthCm: '32', caseHeightCm: '20', caseWeightKg: '14.5', caseVolumeCbm: '0.026880' },
    { sku: 'SCM-SAC-38-120', name: 'Bendera SCM Sachet 38g', category: 'condensed_milk', unitSize: '38g', unitsPerCase: 120, caseLengthCm: '45', caseWidthCm: '30', caseHeightCm: '22', caseWeightKg: '6.0', caseVolumeCbm: '0.029700' },
    // Powdered Milk
    { sku: 'PWD-FC-400-24', name: 'FF Full Cream Powder 400g', category: 'powdered_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.0', caseVolumeCbm: '0.048384' },
    { sku: 'PWD-FC-800-18', name: 'FF Full Cream Powder 800g', category: 'powdered_milk', unitSize: '800g', unitsPerCase: 18, caseLengthCm: '52', caseWidthCm: '36', caseHeightCm: '30', caseWeightKg: '16.0', caseVolumeCbm: '0.056160' },
    { sku: 'PWD-KMP-30-120', name: 'FF Kompleta Sachet 30g', category: 'powdered_milk', unitSize: '30g', unitsPerCase: 120, caseLengthCm: '40', caseWidthCm: '28', caseHeightCm: '20', caseWeightKg: '5.0', caseVolumeCbm: '0.022400' },
    // Growing Up Milk
    { sku: 'GUM-PG-200-24', name: 'Primagro 200g', category: 'growing_up_milk', unitSize: '200g', unitsPerCase: 24, caseLengthCm: '44', caseWidthCm: '32', caseHeightCm: '24', caseWeightKg: '6.0', caseVolumeCbm: '0.033792' },
    { sku: 'GUM-PG-400-24', name: 'Primagro 400g', category: 'growing_up_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.5', caseVolumeCbm: '0.048384' },
    { sku: 'GUM-PG-800-12', name: 'Primagro 800g', category: 'growing_up_milk', unitSize: '800g', unitsPerCase: 12, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '24', caseWeightKg: '11.0', caseVolumeCbm: '0.041472' },
    { sku: 'GUM-PG-1200-8', name: 'Primagro 1200g', category: 'growing_up_milk', unitSize: '1200g', unitsPerCase: 8, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '26', caseWeightKg: '11.0', caseVolumeCbm: '0.044928' },
    { sku: 'GUM-FF123-400-24', name: 'FF 123 400g', category: 'growing_up_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.5', caseVolumeCbm: '0.048384' },
    // Maternal Milk
    { sku: 'MAT-PM-200-24', name: 'Primamum 200g', category: 'maternal_milk', unitSize: '200g', unitsPerCase: 24, caseLengthCm: '44', caseWidthCm: '32', caseHeightCm: '24', caseWeightKg: '6.0', caseVolumeCbm: '0.033792' },
    { sku: 'MAT-PM-400-24', name: 'Primamum 400g', category: 'maternal_milk', unitSize: '400g', unitsPerCase: 24, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '28', caseWeightKg: '11.5', caseVolumeCbm: '0.048384' },
    { sku: 'MAT-PM-800-12', name: 'Primamum 800g', category: 'maternal_milk', unitSize: '800g', unitsPerCase: 12, caseLengthCm: '48', caseWidthCm: '36', caseHeightCm: '24', caseWeightKg: '11.0', caseVolumeCbm: '0.041472' },
  ])
  .returning();
console.log(`  Seeded ${seededProducts.length} products`);
```

**Step 4: Add vehicle types seed data**

Add right after the products seeding:

```ts
// --- Vehicle Types ---
console.log('Seeding vehicle types...');
const seededVehicleTypes = await db
  .insert(vehicleTypes)
  .values([
    { code: 'PICKUP', name: 'Pickup (Carry/L300)', capacityKg: 1500, capacityCbm: '2.00', lengthM: '2.50', widthM: '1.50', heightM: '1.30', costPerTripIdr: 500000, axles: 2, wheels: 4, suitableFor: ['GT_LAND'] },
    { code: 'BLIND_VAN', name: 'Blind Van (Gran Max)', capacityKg: 750, capacityCbm: '3.00', lengthM: '2.40', widthM: '1.40', heightM: '1.20', costPerTripIdr: 400000, axles: 2, wheels: 4, suitableFor: ['GT_LAND'] },
    { code: 'CDE', name: 'Colt Diesel Engkel (CDE)', capacityKg: 2000, capacityCbm: '6.00', lengthM: '3.30', widthM: '1.80', heightM: '1.80', costPerTripIdr: 1200000, axles: 2, wheels: 4, suitableFor: ['GT_LAND', 'MT'] },
    { code: 'CDD', name: 'Colt Diesel Double (CDD)', capacityKg: 4000, capacityCbm: '14.00', lengthM: '4.00', widthM: '2.00', heightM: '2.00', costPerTripIdr: 2000000, axles: 2, wheels: 6, suitableFor: ['GT_LAND', 'MT'] },
    { code: 'CDD_LONG', name: 'CDD Long/Jumbo', capacityKg: 6000, capacityCbm: '22.00', lengthM: '6.00', widthM: '2.20', heightM: '2.20', costPerTripIdr: 2800000, axles: 2, wheels: 6, suitableFor: ['GT_LAND', 'MT', 'STO'] },
    { code: 'FUSO', name: 'Fuso Box', capacityKg: 10000, capacityCbm: '28.00', lengthM: '5.50', widthM: '2.20', heightM: '2.40', costPerTripIdr: 4500000, axles: 2, wheels: 6, suitableFor: ['GT_LAND', 'MT', 'STO'] },
    { code: 'TRONTON', name: 'Tronton 3-Axle', capacityKg: 20000, capacityCbm: '45.00', lengthM: '8.00', widthM: '2.40', heightM: '2.40', costPerTripIdr: 7500000, axles: 3, wheels: 10, suitableFor: ['GT_LAND', 'MT', 'STO'] },
    { code: 'TRONTON_WB', name: 'Tronton Wingbox', capacityKg: 20000, capacityCbm: '58.00', lengthM: '9.40', widthM: '2.40', heightM: '2.90', costPerTripIdr: 8500000, axles: 3, wheels: 10, suitableFor: ['GT_LAND', 'MT', 'STO'] },
    { code: 'CONTAINER_20', name: 'Container 20ft', capacityKg: 25000, capacityCbm: '28.00', lengthM: '5.90', widthM: '2.35', heightM: '2.39', costPerTripIdr: 12000000, axles: 3, wheels: 10, suitableFor: ['GT_SEA'] },
    { code: 'CONTAINER_40', name: 'Container 40ft', capacityKg: 26500, capacityCbm: '58.00', lengthM: '12.00', widthM: '2.35', heightM: '2.39', costPerTripIdr: 18000000, axles: 3, wheels: 10, suitableFor: ['GT_SEA'] },
  ])
  .returning();
console.log(`  Seeded ${seededVehicleTypes.length} vehicle types`);
```

**Step 5: Run seed**

Run: `cd /Users/rajusingh/personal/frisianflag && bun run db:seed`

Expected: Seed completes with output showing product and vehicle type counts.

**Step 6: Commit**

```bash
git add packages/db/src/seed.ts
git commit -m "feat: add seed data for products and vehicle types"
```

---

## Task 7: Add Zod Validation Schemas for Products, Vehicle Types, and Consignment

**Files:**
- Create: `packages/shared/src/schemas/product.ts`
- Create: `packages/shared/src/schemas/vehicle-type.ts`
- Create: `packages/shared/src/schemas/consignment.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/shared/src/types/index.ts`

**Step 1: Create product validation schema**

Create `packages/shared/src/schemas/product.ts`:

```ts
import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['uht_milk', 'condensed_milk', 'powdered_milk', 'growing_up_milk', 'maternal_milk']),
  unitSize: z.string().min(1),
  unitsPerCase: z.number().int().positive(),
  caseLengthCm: z.number().positive(),
  caseWidthCm: z.number().positive(),
  caseHeightCm: z.number().positive(),
  caseWeightKg: z.number().positive(),
});

export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});
```

**Step 2: Create vehicle type validation schema**

Create `packages/shared/src/schemas/vehicle-type.ts`:

```ts
import { z } from 'zod';

export const createVehicleTypeSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  capacityKg: z.number().int().positive(),
  capacityCbm: z.number().positive(),
  lengthM: z.number().positive(),
  widthM: z.number().positive(),
  heightM: z.number().positive(),
  costPerTripIdr: z.number().int().positive(),
  axles: z.number().int().positive(),
  wheels: z.number().int().positive(),
  suitableFor: z.array(z.enum(['GT_LAND', 'GT_SEA', 'MT', 'STO'])).min(1),
});

export const updateVehicleTypeSchema = createVehicleTypeSchema.partial().extend({
  isActive: z.boolean().optional(),
});
```

**Step 3: Create consignment validation schema**

Create `packages/shared/src/schemas/consignment.ts`:

```ts
import { z } from 'zod';

export const consignmentCalculateSchema = z.object({
  items: z.array(z.object({
    productId: z.string().uuid(),
    caseQuantity: z.number().int().positive(),
  })).min(1),
  plantId: z.string().uuid(),
  distributorId: z.string().uuid(),
  category: z.enum(['GT_LAND', 'GT_SEA', 'MT', 'STO']),
});

export const createConsignmentPlanSchema = z.object({
  plantId: z.string().uuid(),
  distributorId: z.string().uuid(),
  category: z.enum(['GT_LAND', 'GT_SEA', 'MT', 'STO']),
  items: z.array(z.object({
    productId: z.string().uuid(),
    caseQuantity: z.number().int().positive(),
  })).min(1),
  selectedRecommendationIndex: z.number().int().min(0).max(2),
});
```

**Step 4: Add exports to barrel files**

Add to `packages/shared/src/index.ts` in the Schemas section:

```ts
export { createProductSchema, updateProductSchema } from './schemas/product.js';
export { createVehicleTypeSchema, updateVehicleTypeSchema } from './schemas/vehicle-type.js';
export {
  consignmentCalculateSchema,
  createConsignmentPlanSchema,
} from './schemas/consignment.js';
```

Add to the Types section:

```ts
export type {
  CreateProductInput,
  UpdateProductInput,
  CreateVehicleTypeInput,
  UpdateVehicleTypeInput,
  ConsignmentCalculateInput,
  CreateConsignmentPlanInput,
} from './types/index.js';
```

**Step 5: Add types to types/index.ts**

Add to `packages/shared/src/types/index.ts`:

```ts
// Product types
import type { createProductSchema, updateProductSchema } from '../schemas/product.js';
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

// Vehicle type types
import type { createVehicleTypeSchema, updateVehicleTypeSchema } from '../schemas/vehicle-type.js';
export type CreateVehicleTypeInput = z.infer<typeof createVehicleTypeSchema>;
export type UpdateVehicleTypeInput = z.infer<typeof updateVehicleTypeSchema>;

// Consignment types
import type { consignmentCalculateSchema, createConsignmentPlanSchema } from '../schemas/consignment.js';
export type ConsignmentCalculateInput = z.infer<typeof consignmentCalculateSchema>;
export type CreateConsignmentPlanInput = z.infer<typeof createConsignmentPlanSchema>;
```

**Step 6: Commit**

```bash
git add packages/shared/src/schemas/product.ts packages/shared/src/schemas/vehicle-type.ts packages/shared/src/schemas/consignment.ts packages/shared/src/index.ts packages/shared/src/types/index.ts
git commit -m "feat: add Zod validation schemas for products, vehicle types, and consignment"
```

---

## Task 8: Create Products CRUD API Routes

**Files:**
- Create: `apps/api/src/routes/products.ts`
- Modify: `apps/api/src/index.ts`

**Step 1: Create products route file**

Create `apps/api/src/routes/products.ts`:

```ts
import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { products } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const productRoutes = new Elysia({ prefix: '/products' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const search = query.search as string | undefined;
      const sortField = (query.sort as string) || 'name';
      const sortOrder = (query.order as 'asc' | 'desc') || 'asc';

      const searchCondition = search
        ? buildSearchCondition([products.sku, products.name], search)
        : undefined;

      const categoryCondition = query.category
        ? eq(products.category, query.category)
        : undefined;

      const activeCondition = eq(products.isActive, true);

      const conditions = and(searchCondition, categoryCondition, activeCondition);

      const sortColumn =
        sortField === 'sku' ? products.sku :
        sortField === 'category' ? products.category :
        sortField === 'createdAt' ? products.createdAt :
        products.name;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(products)
          .where(conditions || undefined)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(products)
          .where(conditions || undefined),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        search: t.Optional(t.String()),
        sort: t.Optional(t.String()),
        order: t.Optional(t.String()),
        category: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const product = await db.query.products.findFirst({
        where: eq(products.id, params.id),
      });
      if (!product) {
        set.status = 404;
        return { error: 'Product not found' };
      }
      return product;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      const existing = await db.query.products.findFirst({
        where: eq(products.sku, body.sku),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Product with this SKU already exists' };
      }

      const caseVolumeCbm = (
        Number(body.caseLengthCm) *
        Number(body.caseWidthCm) *
        Number(body.caseHeightCm) /
        1000000
      ).toFixed(6);

      const [product] = await db
        .insert(products)
        .values({
          sku: body.sku,
          name: body.name,
          category: body.category,
          unitSize: body.unitSize,
          unitsPerCase: Number(body.unitsPerCase),
          caseLengthCm: body.caseLengthCm,
          caseWidthCm: body.caseWidthCm,
          caseHeightCm: body.caseHeightCm,
          caseWeightKg: body.caseWeightKg,
          caseVolumeCbm,
        })
        .returning();

      set.status = 201;
      return product;
    },
    {
      role: ['ffi_admin'],
      body: t.Object({
        sku: t.String({ minLength: 1 }),
        name: t.String({ minLength: 1 }),
        category: t.String(),
        unitSize: t.String({ minLength: 1 }),
        unitsPerCase: t.String(),
        caseLengthCm: t.String(),
        caseWidthCm: t.String(),
        caseHeightCm: t.String(),
        caseWeightKg: t.String(),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.products.findFirst({
        where: eq(products.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Product not found' };
      }

      const updateData: Record<string, unknown> = { ...body, updatedAt: new Date() };

      if (body.caseLengthCm || body.caseWidthCm || body.caseHeightCm) {
        const l = Number(body.caseLengthCm || existing.caseLengthCm);
        const w = Number(body.caseWidthCm || existing.caseWidthCm);
        const h = Number(body.caseHeightCm || existing.caseHeightCm);
        updateData.caseVolumeCbm = (l * w * h / 1000000).toFixed(6);
      }

      const [updated] = await db
        .update(products)
        .set(updateData)
        .where(eq(products.id, params.id))
        .returning();

      return updated;
    },
    {
      role: ['ffi_admin'],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        sku: t.Optional(t.String({ minLength: 1 })),
        name: t.Optional(t.String({ minLength: 1 })),
        category: t.Optional(t.String()),
        unitSize: t.Optional(t.String()),
        unitsPerCase: t.Optional(t.String()),
        caseLengthCm: t.Optional(t.String()),
        caseWidthCm: t.Optional(t.String()),
        caseHeightCm: t.Optional(t.String()),
        caseWeightKg: t.Optional(t.String()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
```

**Step 2: Register route in API index**

Add to `apps/api/src/index.ts`:

Import: `import { productRoutes } from './routes/products';`

In the `.group('/api', ...)` chain: `.use(productRoutes)`

**Step 3: Verify API starts**

Run: Check that port 3000 is running or restart the API.

**Step 4: Commit**

```bash
git add apps/api/src/routes/products.ts apps/api/src/index.ts
git commit -m "feat: add products CRUD API endpoints"
```

---

## Task 9: Create Vehicle Types CRUD API Routes

**Files:**
- Create: `apps/api/src/routes/vehicle-types.ts`
- Modify: `apps/api/src/index.ts`

**Step 1: Create vehicle types route file**

Create `apps/api/src/routes/vehicle-types.ts`:

```ts
import { Elysia, t } from 'elysia';
import { eq, count, and } from 'drizzle-orm';
import { db } from '@wmt/db';
import { vehicleTypes } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import {
  buildSearchCondition,
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';

export const vehicleTypeRoutes = new Elysia({ prefix: '/vehicle-types' })
  .use(jwtPlugin)
  .get(
    '/',
    async ({ query }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);
      const search = query.search as string | undefined;
      const sortField = (query.sort as string) || 'name';
      const sortOrder = (query.order as 'asc' | 'desc') || 'asc';

      const searchCondition = search
        ? buildSearchCondition([vehicleTypes.code, vehicleTypes.name], search)
        : undefined;

      const activeCondition = eq(vehicleTypes.isActive, true);
      const conditions = and(searchCondition, activeCondition);

      const sortColumn =
        sortField === 'code' ? vehicleTypes.code :
        sortField === 'capacityKg' ? vehicleTypes.capacityKg :
        sortField === 'createdAt' ? vehicleTypes.createdAt :
        vehicleTypes.name;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(vehicleTypes)
          .where(conditions || undefined)
          .orderBy(getSortOrder(sortColumn, sortOrder))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(vehicleTypes)
          .where(conditions || undefined),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      auth: true,
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        search: t.Optional(t.String()),
        sort: t.Optional(t.String()),
        order: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/:id',
    async ({ params, set }) => {
      const vt = await db.query.vehicleTypes.findFirst({
        where: eq(vehicleTypes.id, params.id),
      });
      if (!vt) {
        set.status = 404;
        return { error: 'Vehicle type not found' };
      }
      return vt;
    },
    {
      auth: true,
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/',
    async ({ body, set }) => {
      const existing = await db.query.vehicleTypes.findFirst({
        where: eq(vehicleTypes.code, body.code),
      });
      if (existing) {
        set.status = 409;
        return { error: 'Vehicle type with this code already exists' };
      }

      const [vt] = await db
        .insert(vehicleTypes)
        .values({
          code: body.code,
          name: body.name,
          capacityKg: Number(body.capacityKg),
          capacityCbm: body.capacityCbm,
          lengthM: body.lengthM,
          widthM: body.widthM,
          heightM: body.heightM,
          costPerTripIdr: Number(body.costPerTripIdr),
          axles: Number(body.axles),
          wheels: Number(body.wheels),
          suitableFor: body.suitableFor,
        })
        .returning();

      set.status = 201;
      return vt;
    },
    {
      role: ['ffi_admin'],
      body: t.Object({
        code: t.String({ minLength: 1 }),
        name: t.String({ minLength: 1 }),
        capacityKg: t.String(),
        capacityCbm: t.String(),
        lengthM: t.String(),
        widthM: t.String(),
        heightM: t.String(),
        costPerTripIdr: t.String(),
        axles: t.String(),
        wheels: t.String(),
        suitableFor: t.Array(t.String()),
      }),
    }
  )
  .patch(
    '/:id',
    async ({ params, body, set }) => {
      const existing = await db.query.vehicleTypes.findFirst({
        where: eq(vehicleTypes.id, params.id),
      });
      if (!existing) {
        set.status = 404;
        return { error: 'Vehicle type not found' };
      }

      const [updated] = await db
        .update(vehicleTypes)
        .set({
          ...body,
          updatedAt: new Date(),
        })
        .where(eq(vehicleTypes.id, params.id))
        .returning();

      return updated;
    },
    {
      role: ['ffi_admin'],
      params: t.Object({ id: t.String() }),
      body: t.Object({
        code: t.Optional(t.String({ minLength: 1 })),
        name: t.Optional(t.String({ minLength: 1 })),
        capacityKg: t.Optional(t.String()),
        capacityCbm: t.Optional(t.String()),
        lengthM: t.Optional(t.String()),
        widthM: t.Optional(t.String()),
        heightM: t.Optional(t.String()),
        costPerTripIdr: t.Optional(t.String()),
        axles: t.Optional(t.String()),
        wheels: t.Optional(t.String()),
        suitableFor: t.Optional(t.Array(t.String())),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  );
```

**Step 2: Register route in API index**

Add import: `import { vehicleTypeRoutes } from './routes/vehicle-types';`

Add `.use(vehicleTypeRoutes)` to the group chain.

**Step 3: Commit**

```bash
git add apps/api/src/routes/vehicle-types.ts apps/api/src/index.ts
git commit -m "feat: add vehicle types CRUD API endpoints"
```

---

## Task 10: Create Bin-Packing Optimization Service

**Files:**
- Create: `apps/api/src/services/consignment-optimizer.ts`

**Step 1: Create the optimization service**

Create `apps/api/src/services/consignment-optimizer.ts`:

```ts
import { LOADING_EFFICIENCY_FACTOR } from '@wmt/shared';

interface ProductItem {
  productId: string;
  caseQuantity: number;
  caseWeightKg: number;
  caseVolumeCbm: number;
}

interface VehicleTypeOption {
  id: string;
  code: string;
  name: string;
  capacityKg: number;
  capacityCbm: number;
  costPerTripIdr: number;
}

interface VehicleAllocation {
  vehicleTypeId: string;
  vehicleTypeCode: string;
  vehicleTypeName: string;
  quantity: number;
  costPerTrip: number;
}

export interface OptimizationResult {
  vehicles: VehicleAllocation[];
  totalCostIdr: number;
  totalCapacityKg: number;
  totalCapacityCbm: number;
  weightUtilizationPct: number;
  volumeUtilizationPct: number;
  vehicleCount: number;
}

export function optimizeVehicles(
  items: ProductItem[],
  availableVehicles: VehicleTypeOption[],
  category: string,
): OptimizationResult[] {
  // Step 1: Calculate totals
  let totalWeight = 0;
  let totalVolume = 0;
  for (const item of items) {
    totalWeight += item.caseQuantity * item.caseWeightKg;
    totalVolume += item.caseQuantity * item.caseVolumeCbm;
  }

  // Apply loading efficiency factor
  const requiredWeight = totalWeight / LOADING_EFFICIENCY_FACTOR;
  const requiredVolume = totalVolume / LOADING_EFFICIENCY_FACTOR;

  if (availableVehicles.length === 0) {
    return [];
  }

  // Sort vehicles by cost efficiency (cost per CBM)
  const sorted = [...availableVehicles].sort(
    (a, b) => (a.costPerTripIdr / a.capacityCbm) - (b.costPerTripIdr / b.capacityCbm)
  );

  const candidates: OptimizationResult[] = [];

  // Generate single-type combinations
  for (const vt of sorted) {
    const unitsNeeded = Math.max(
      Math.ceil(requiredWeight / vt.capacityKg),
      Math.ceil(requiredVolume / vt.capacityCbm),
    );
    if (unitsNeeded > 10) continue;

    candidates.push(buildResult(
      [{ vt, quantity: unitsNeeded }],
      totalWeight,
      totalVolume,
    ));
  }

  // Generate two-type combinations
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const big = sorted[i].capacityCbm > sorted[j].capacityCbm ? sorted[i] : sorted[j];
      const small = big === sorted[i] ? sorted[j] : sorted[i];

      // Try 1 big + N small, 2 big + N small, etc.
      for (let bigCount = 1; bigCount <= 5; bigCount++) {
        const remainingWeight = requiredWeight - bigCount * big.capacityKg;
        const remainingVolume = requiredVolume - bigCount * big.capacityCbm;

        if (remainingWeight <= 0 && remainingVolume <= 0) {
          candidates.push(buildResult(
            [{ vt: big, quantity: bigCount }],
            totalWeight,
            totalVolume,
          ));
          break;
        }

        const smallCount = Math.max(
          Math.ceil(Math.max(0, remainingWeight) / small.capacityKg),
          Math.ceil(Math.max(0, remainingVolume) / small.capacityCbm),
        );

        if (bigCount + smallCount > 10) continue;

        candidates.push(buildResult(
          [
            { vt: big, quantity: bigCount },
            { vt: small, quantity: smallCount },
          ],
          totalWeight,
          totalVolume,
        ));
      }
    }
  }

  // Sort by cost (primary), utilization (secondary), vehicle count (tertiary)
  candidates.sort((a, b) => {
    if (a.totalCostIdr !== b.totalCostIdr) return a.totalCostIdr - b.totalCostIdr;
    const aUtil = Math.max(a.weightUtilizationPct, a.volumeUtilizationPct);
    const bUtil = Math.max(b.weightUtilizationPct, b.volumeUtilizationPct);
    if (aUtil !== bUtil) return bUtil - aUtil; // Higher utilization first
    return a.vehicleCount - b.vehicleCount;
  });

  // Deduplicate by vehicle combination signature
  const seen = new Set<string>();
  const unique: OptimizationResult[] = [];
  for (const c of candidates) {
    const sig = c.vehicles
      .map((v) => `${v.vehicleTypeCode}:${v.quantity}`)
      .sort()
      .join('|');
    if (!seen.has(sig)) {
      seen.add(sig);
      unique.push(c);
    }
  }

  return unique.slice(0, 3);
}

function buildResult(
  allocations: { vt: VehicleTypeOption; quantity: number }[],
  totalWeight: number,
  totalVolume: number,
): OptimizationResult {
  const vehicles: VehicleAllocation[] = allocations.map(({ vt, quantity }) => ({
    vehicleTypeId: vt.id,
    vehicleTypeCode: vt.code,
    vehicleTypeName: vt.name,
    quantity,
    costPerTrip: vt.costPerTripIdr,
  }));

  const totalCostIdr = allocations.reduce(
    (sum, { vt, quantity }) => sum + vt.costPerTripIdr * quantity,
    0,
  );
  const totalCapacityKg = allocations.reduce(
    (sum, { vt, quantity }) => sum + vt.capacityKg * quantity,
    0,
  );
  const totalCapacityCbm = allocations.reduce(
    (sum, { vt, quantity }) => sum + vt.capacityCbm * quantity,
    0,
  );

  return {
    vehicles,
    totalCostIdr,
    totalCapacityKg,
    totalCapacityCbm,
    weightUtilizationPct: Math.round((totalWeight / totalCapacityKg) * 100),
    volumeUtilizationPct: Math.round((totalVolume / totalCapacityCbm) * 100),
    vehicleCount: allocations.reduce((sum, { quantity }) => sum + quantity, 0),
  };
}
```

**Step 2: Commit**

```bash
git add apps/api/src/services/consignment-optimizer.ts
git commit -m "feat: add bin-packing vehicle optimization service"
```

---

## Task 11: Create Consignment API Routes

**Files:**
- Create: `apps/api/src/routes/consignment.ts`
- Modify: `apps/api/src/index.ts`

**Step 1: Create consignment route file**

Create `apps/api/src/routes/consignment.ts`:

```ts
import { Elysia, t } from 'elysia';
import { eq, count, and, inArray, sql } from 'drizzle-orm';
import { db } from '@wmt/db';
import { products, vehicleTypes, consignmentPlans, consignmentPlanItems, deliveryOrders, allocations } from '@wmt/db';
import { jwtPlugin } from '../middleware/auth';
import {
  getPaginationOffset,
  getSortOrder,
  paginatedResponse,
} from '../services/pagination';
import { optimizeVehicles } from '../services/consignment-optimizer';

export const consignmentRoutes = new Elysia({ prefix: '/consignment' })
  .use(jwtPlugin)
  .post(
    '/calculate',
    async ({ body, set }) => {
      // Fetch products for the given items
      const productIds = body.items.map((item: { productId: string }) => item.productId);
      const productRows = await db
        .select()
        .from(products)
        .where(and(
          inArray(products.id, productIds),
          eq(products.isActive, true),
        ));

      if (productRows.length !== productIds.length) {
        set.status = 400;
        return { error: 'One or more products not found or inactive' };
      }

      const productMap = new Map(productRows.map((p) => [p.id, p]));

      // Build items with physical properties
      const optimizerItems = body.items.map((item: { productId: string; caseQuantity: number }) => {
        const p = productMap.get(item.productId)!;
        return {
          productId: item.productId,
          caseQuantity: item.caseQuantity,
          caseWeightKg: Number(p.caseWeightKg),
          caseVolumeCbm: Number(p.caseVolumeCbm),
        };
      });

      // Fetch suitable vehicle types
      const allVehicleTypes = await db
        .select()
        .from(vehicleTypes)
        .where(eq(vehicleTypes.isActive, true));

      const suitableVehicles = allVehicleTypes
        .filter((vt) => vt.suitableFor?.includes(body.category))
        .map((vt) => ({
          id: vt.id,
          code: vt.code,
          name: vt.name,
          capacityKg: vt.capacityKg,
          capacityCbm: Number(vt.capacityCbm),
          costPerTripIdr: vt.costPerTripIdr,
        }));

      // Calculate totals
      let totalWeightKg = 0;
      let totalVolumeCbm = 0;
      for (const item of optimizerItems) {
        totalWeightKg += item.caseQuantity * item.caseWeightKg;
        totalVolumeCbm += item.caseQuantity * item.caseVolumeCbm;
      }

      // Run optimizer
      const recommendations = optimizeVehicles(optimizerItems, suitableVehicles, body.category);

      return {
        totalWeightKg: Math.round(totalWeightKg * 100) / 100,
        totalVolumeCbm: Math.round(totalVolumeCbm * 1000000) / 1000000,
        totalCases: body.items.reduce((sum: number, item: { caseQuantity: number }) => sum + item.caseQuantity, 0),
        recommendations,
      };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      body: t.Object({
        items: t.Array(t.Object({
          productId: t.String(),
          caseQuantity: t.Number(),
        })),
        plantId: t.String(),
        distributorId: t.String(),
        category: t.String(),
      }),
    }
  )
  .post(
    '/plans',
    async ({ body, set, user }) => {
      // Fetch products to calculate totals
      const productIds = body.items.map((item: { productId: string }) => item.productId);
      const productRows = await db
        .select()
        .from(products)
        .where(inArray(products.id, productIds));

      const productMap = new Map(productRows.map((p) => [p.id, p]));

      let totalWeightKg = 0;
      let totalVolumeCbm = 0;
      const planItems = body.items.map((item: { productId: string; caseQuantity: number }) => {
        const p = productMap.get(item.productId)!;
        const weight = item.caseQuantity * Number(p.caseWeightKg);
        const volume = item.caseQuantity * Number(p.caseVolumeCbm);
        totalWeightKg += weight;
        totalVolumeCbm += volume;
        return {
          productId: item.productId,
          caseQuantity: item.caseQuantity,
          totalWeightKg: weight.toFixed(4),
          totalVolumeCbm: volume.toFixed(6),
        };
      });

      // Re-run optimization to get the selected result
      const allVehicleTypes = await db
        .select()
        .from(vehicleTypes)
        .where(eq(vehicleTypes.isActive, true));

      const suitableVehicles = allVehicleTypes
        .filter((vt) => vt.suitableFor?.includes(body.category))
        .map((vt) => ({
          id: vt.id,
          code: vt.code,
          name: vt.name,
          capacityKg: vt.capacityKg,
          capacityCbm: Number(vt.capacityCbm),
          costPerTripIdr: vt.costPerTripIdr,
        }));

      const optimizerItems = body.items.map((item: { productId: string; caseQuantity: number }) => {
        const p = productMap.get(item.productId)!;
        return {
          productId: item.productId,
          caseQuantity: item.caseQuantity,
          caseWeightKg: Number(p.caseWeightKg),
          caseVolumeCbm: Number(p.caseVolumeCbm),
        };
      });

      const recommendations = optimizeVehicles(optimizerItems, suitableVehicles, body.category);
      const selectedResult = recommendations[body.selectedRecommendationIndex] || recommendations[0];

      // Generate plan code
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const countResult = await db
        .select({ count: count() })
        .from(consignmentPlans)
        .where(sql`${consignmentPlans.planCode} like ${'CSG-' + today + '%'}`);
      const seq = String(countResult[0].count + 1).padStart(3, '0');
      const planCode = `CSG-${today}-${seq}`;

      // Insert plan
      const [plan] = await db
        .insert(consignmentPlans)
        .values({
          planCode,
          plantId: body.plantId,
          distributorId: body.distributorId,
          category: body.category,
          totalWeightKg: totalWeightKg.toFixed(4),
          totalVolumeCbm: totalVolumeCbm.toFixed(6),
          status: 'draft',
          optimizationResult: selectedResult,
          createdBy: user.id,
        })
        .returning();

      // Insert items
      await db.insert(consignmentPlanItems).values(
        planItems.map((item) => ({
          consignmentPlanId: plan.id,
          ...item,
        })),
      );

      set.status = 201;
      return plan;
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      body: t.Object({
        plantId: t.String(),
        distributorId: t.String(),
        category: t.String(),
        items: t.Array(t.Object({
          productId: t.String(),
          caseQuantity: t.Number(),
        })),
        selectedRecommendationIndex: t.Number(),
      }),
    }
  )
  .get(
    '/plans',
    async ({ query }) => {
      const page = Number(query.page) || 1;
      const limit = Math.min(Number(query.limit) || 20, 100);
      const offset = getPaginationOffset(page, limit);

      const statusCondition = query.status
        ? eq(consignmentPlans.status, query.status)
        : undefined;

      const [data, totalResult] = await Promise.all([
        db
          .select()
          .from(consignmentPlans)
          .where(statusCondition || undefined)
          .orderBy(getSortOrder(consignmentPlans.createdAt, 'desc'))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: count() })
          .from(consignmentPlans)
          .where(statusCondition || undefined),
      ]);

      return paginatedResponse(data, totalResult[0].count, page, limit);
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        status: t.Optional(t.String()),
      }),
    }
  )
  .get(
    '/plans/:id',
    async ({ params, set }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }

      const items = await db
        .select({
          id: consignmentPlanItems.id,
          productId: consignmentPlanItems.productId,
          caseQuantity: consignmentPlanItems.caseQuantity,
          totalWeightKg: consignmentPlanItems.totalWeightKg,
          totalVolumeCbm: consignmentPlanItems.totalVolumeCbm,
          productSku: products.sku,
          productName: products.name,
          productCategory: products.category,
          unitSize: products.unitSize,
        })
        .from(consignmentPlanItems)
        .innerJoin(products, eq(consignmentPlanItems.productId, products.id))
        .where(eq(consignmentPlanItems.consignmentPlanId, plan.id));

      return { ...plan, items };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      params: t.Object({ id: t.String() }),
    }
  )
  .post(
    '/plans/:id/confirm',
    async ({ params, set, user }) => {
      const plan = await db.query.consignmentPlans.findFirst({
        where: eq(consignmentPlans.id, params.id),
      });
      if (!plan) {
        set.status = 404;
        return { error: 'Consignment plan not found' };
      }
      if (plan.status !== 'draft') {
        set.status = 400;
        return { error: 'Only draft plans can be confirmed' };
      }

      // Generate DO number
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const doCountResult = await db
        .select({ count: count() })
        .from(deliveryOrders)
        .where(sql`${deliveryOrders.doNumber} like ${'DO-CSG-' + today + '%'}`);
      const doSeq = String(doCountResult[0].count + 1).padStart(3, '0');
      const doNumber = `DO-CSG-${today}-${doSeq}`;

      // Create delivery order
      const [createdDO] = await db
        .insert(deliveryOrders)
        .values({
          doNumber,
          category: plan.category,
          plantId: plan.plantId,
          distributorId: plan.distributorId,
          volumeCbm: plan.totalVolumeCbm,
          weightKg: plan.totalWeightKg,
        })
        .returning();

      // Update plan status
      await db
        .update(consignmentPlans)
        .set({ status: 'ordered', updatedAt: new Date() })
        .where(eq(consignmentPlans.id, params.id));

      return {
        deliveryOrder: createdDO,
        planCode: plan.planCode,
        status: 'ordered',
      };
    },
    {
      role: ['ffi_admin', 'ffi_planner'],
      params: t.Object({ id: t.String() }),
    }
  );
```

**Step 2: Register route in API index**

Add import: `import { consignmentRoutes } from './routes/consignment';`

Add `.use(consignmentRoutes)` to the group chain.

**Step 3: Verify API compiles**

Restart API or verify no TS errors.

**Step 4: Commit**

```bash
git add apps/api/src/routes/consignment.ts apps/api/src/index.ts
git commit -m "feat: add consignment planning API with optimization endpoint"
```

---

## Task 12: Add Konsinyasi Tab to Perencanaan Page

**Files:**
- Modify: `apps/web/src/pages/perencanaan.tsx`

**Step 1: Refactor perencanaan.tsx to add tab structure**

This is the largest frontend change. Wrap the existing content in a "Kapasitas" tab and add a new "Konsinyasi" tab.

Replace the entire `PerencanaanPage` component. The existing capacity planning content becomes the first tab. The new Konsinyasi tab gets the 3-panel layout with:
- Left panel: Product selector with category filter, quantity inputs, running totals
- Top-right: Plant/distributor/category selectors + Calculate button
- Bottom-right: Recommendation cards with cost, utilization bars, select buttons

Key additions to imports:
```ts
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Calculator, Package, Truck as TruckIcon } from 'lucide-react';
```

The Konsinyasi tab component should:
1. `useQuery` for products list with category filter (GET `/products?limit=100&category=...`)
2. `useQuery` for plants list (GET `/plants?limit=100`)
3. `useQuery` for distributors list (GET `/distributors?limit=100`)
4. Local state for: selected quantities `Record<string, number>`, selected plant/distributor/category
5. `useMutation` for calculate (POST `/consignment/calculate`)
6. `useMutation` for save plan (POST `/consignment/plans`)
7. `useMutation` for confirm plan (POST `/consignment/plans/:id/confirm`)
8. Display recommendations as cards with utilization progress bars
9. Format IDR costs with `Intl.NumberFormat('id-ID')`

**Step 2: Verify the page renders**

Open the app at http://localhost:5173/perencanaan and verify both tabs work.

**Step 3: Commit**

```bash
git add apps/web/src/pages/perencanaan.tsx
git commit -m "feat: add Konsinyasi tab to Perencanaan page with vehicle optimization"
```

---

## Task 13: Create Products Master Data Page

**Files:**
- Create: `apps/web/src/pages/master/products.tsx`
- Modify: `apps/web/src/router.tsx`
- Modify: `apps/web/src/layouts/app-layout.tsx`

**Step 1: Create the products master page**

Create `apps/web/src/pages/master/products.tsx` following the exact pattern from `vehicles.tsx`:
- Search + pagination
- Dialog for create/edit form with fields: sku, name, category (select), unitSize, unitsPerCase, caseLengthCm, caseWidthCm, caseHeightCm, caseWeightKg
- Table columns: SKU, Name, Category, Unit Size, Units/Case, Case Weight, Case Volume, Active status
- Row actions: Edit, Deactivate
- Query key: `['products', { search, page }]`
- API paths: GET/POST `/products`, PATCH `/products/:id`

**Step 2: Add route**

In `apps/web/src/router.tsx`:
- Import: `import { ProductsPage } from '@/pages/master/products';`
- Add route: `const masterProductsRoute = createRoute({ getParentRoute: () => authenticatedRoute, path: '/master/products', component: ProductsPage });`
- Add to `routeTree` children

**Step 3: Add sidebar nav item**

In `apps/web/src/layouts/app-layout.tsx`:
- Import `Package` icon from lucide-react (already imported)
- Add to Master Data children array: `{ label: 'Products', href: '/master/products', icon: Package }`

**Step 4: Commit**

```bash
git add apps/web/src/pages/master/products.tsx apps/web/src/router.tsx apps/web/src/layouts/app-layout.tsx
git commit -m "feat: add Products master data page"
```

---

## Task 14: Create Vehicle Types Master Data Page

**Files:**
- Create: `apps/web/src/pages/master/vehicle-types.tsx`
- Modify: `apps/web/src/router.tsx`
- Modify: `apps/web/src/layouts/app-layout.tsx`

**Step 1: Create the vehicle types master page**

Create `apps/web/src/pages/master/vehicle-types.tsx` following the same CRUD pattern:
- Table columns: Code, Name, Capacity KG, Capacity CBM, Dimensions, Cost/Trip, Wheels, Suitable For
- Dialog form with all fields
- Format cost with `Intl.NumberFormat('id-ID')`
- `suitableFor` displayed as badges
- Query key: `['vehicle-types', { search, page }]`
- API paths: GET/POST `/vehicle-types`, PATCH `/vehicle-types/:id`

**Step 2: Add route**

In `apps/web/src/router.tsx`:
- Import: `import { VehicleTypesPage } from '@/pages/master/vehicle-types';`
- Add route and to routeTree children

**Step 3: Add sidebar nav item**

In `apps/web/src/layouts/app-layout.tsx`:
- Import `Container` icon from lucide-react (or use `TruckIcon`)
- Add to Master Data children: `{ label: 'Vehicle Types', href: '/master/vehicle-types', icon: Truck }`

**Step 4: Commit**

```bash
git add apps/web/src/pages/master/vehicle-types.tsx apps/web/src/router.tsx apps/web/src/layouts/app-layout.tsx
git commit -m "feat: add Vehicle Types master data page"
```

---

## Task 15: End-to-End Verification

**Step 1: Restart all services**

Check ports 5173 and 3000. If not running:
```bash
cd /Users/rajusingh/personal/frisianflag && bun run dev
```

**Step 2: Re-seed the database**

```bash
cd /Users/rajusingh/personal/frisianflag && bun run db:seed
```

**Step 3: Verify master data pages**

- Navigate to `/master/products` — verify 20 products show
- Navigate to `/master/vehicle-types` — verify 10 vehicle types show

**Step 4: Verify Konsinyasi tab**

- Navigate to `/perencanaan`
- Click "Konsinyasi" tab
- Select a few products with quantities (e.g., 100 cases UHT 225ml + 50 cases SCM Can 370g)
- Select a plant, distributor, and category (GT_LAND)
- Click "Calculate"
- Verify 3 vehicle recommendations appear with costs and utilization bars
- Select one recommendation and save as draft
- Verify the plan appears in the plans list

**Step 5: Verify confirm flow**

- Find the saved draft plan
- Click confirm
- Verify a delivery order is created

**Step 6: Final commit**

```bash
git add -A
git commit -m "feat: complete consignment planning with vehicle optimization"
```
