# Consignment Planning with Vehicle Optimization — Design Document

**Date:** 2026-02-22
**Status:** Approved
**Author:** AI-assisted design

## Overview

Add consignment planning to the Perencanaan page that allows planners to:
1. Select milk box SKUs and quantities
2. Calculate total volume/weight for the consignment
3. Get optimized vehicle type recommendations (minimum-cost bin packing)
4. Generate transport orders to carrier vendors

Integrated as a new "Konsinyasi" tab in the existing Perencanaan page.

## Database Schema

### 4 New Tables

#### `products` — Milk box SKUs with physical dimensions

| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| sku | varchar(50) unique | e.g., `UHT-FC-225-36` |
| name | varchar(200) | e.g., "Frisian Flag Purefarm Full Cream 225ml" |
| category | enum(`uht_milk`, `condensed_milk`, `powdered_milk`, `growing_up_milk`, `maternal_milk`) | Product category |
| unitSize | varchar(50) | e.g., "225ml", "370g" |
| unitsPerCase | integer | e.g., 36 |
| caseLengthCm | decimal | Outer case length |
| caseWidthCm | decimal | Outer case width |
| caseHeightCm | decimal | Outer case height |
| caseWeightKg | decimal | Gross weight per case |
| caseVolumeCbm | decimal(10,6) | L*W*H/1000000 |
| isActive | boolean default true | Soft delete |
| createdAt | timestamp | |
| updatedAt | timestamp | |

#### `vehicle_types` — Indonesian logistics vehicle specifications

| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| code | varchar(30) unique | e.g., `CDE`, `CDD`, `TRONTON_WB` |
| name | varchar(100) | e.g., "Colt Diesel Engkel (CDE)" |
| capacityKg | integer | Max payload weight |
| capacityCbm | decimal | Max cargo volume |
| lengthM | decimal | Cargo area length |
| widthM | decimal | Cargo area width |
| heightM | decimal | Cargo area height |
| costPerTripIdr | integer | Base cost per trip in IDR |
| axles | integer | Number of axles |
| wheels | integer | Number of wheels |
| suitableFor | text[] | e.g., `['GT_LAND', 'MT']` |
| isActive | boolean default true | Soft delete |
| createdAt | timestamp | |
| updatedAt | timestamp | |

#### `consignment_plans` — Saved consignment calculations

| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| planCode | varchar(50) unique | e.g., `CSG-20260222-001` |
| plantId | integer FK→plants | Origin plant |
| distributorId | integer FK→distributors | Destination |
| category | enum(`GT_LAND`, `GT_SEA`, `MT`, `STO`) | Delivery category |
| totalWeightKg | decimal | Calculated total |
| totalVolumeCbm | decimal | Calculated total |
| status | enum(`draft`, `confirmed`, `ordered`) | Plan lifecycle |
| optimizationResult | jsonb | Vehicle combination + cost breakdown |
| createdBy | integer FK→users | |
| createdAt | timestamp | |
| updatedAt | timestamp | |

#### `consignment_plan_items` — SKUs in each plan

| Column | Type | Description |
|--------|------|-------------|
| id | serial PK | |
| consignmentPlanId | integer FK→consignment_plans | Parent plan |
| productId | integer FK→products | Product SKU |
| caseQuantity | integer | Number of cases |
| totalWeightKg | decimal | Calculated: cases * caseWeightKg |
| totalVolumeCbm | decimal | Calculated: cases * caseVolumeCbm |

## Optimization Algorithm

### Greedy + Cost-Optimized Bin Packing

**Step 1 — Calculate totals:**
- Sum all case weights and volumes from selected SKUs
- Apply loading efficiency factor of 85% (real-world pallet gaps, stacking)
- `adjustedWeight = totalWeight / 0.85`
- `adjustedVolume = totalVolume / 0.85`

**Step 2 — Determine constraint type:**
- If `totalWeight / totalVolume > averageVehicleDensity` → weight-limited
- Otherwise → volume-limited

**Step 3 — Generate candidate vehicle combinations:**
- Filter vehicle types by `suitableFor` matching the delivery category
- For each type, calculate units needed:
  - `unitsNeeded = max(ceil(adjustedWeight / capacityKg), ceil(adjustedVolume / capacityCbm))`
- Generate all feasible combinations of up to 3 different vehicle types, max 10 total vehicles
- Prune combinations where total capacity < required

**Step 4 — Score and rank:**
- Primary: Minimize total cost (`sum(costPerTripIdr * quantity)`)
- Secondary: Maximize utilization (prefer fuller trucks)
- Tertiary: Minimize vehicle count

**Step 5 — Return top 3 recommendations:**
Each includes: vehicle combination, total cost IDR, weight utilization %, volume utilization %, loading breakdown per vehicle.

**Runs server-side** in Elysia API. Pure TypeScript, no external solver. Problem scale (< 15 vehicle types, max ~10 vehicles) makes brute-force with pruning fast enough.

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/products` | all | List active products (paginated, filterable by category) |
| POST | `/products` | ffi_admin | Create product SKU |
| PUT | `/products/:id` | ffi_admin | Update product SKU |
| DELETE | `/products/:id` | ffi_admin | Soft-delete |
| GET | `/vehicle-types` | all | List active vehicle types |
| POST | `/vehicle-types` | ffi_admin | Create vehicle type |
| PUT | `/vehicle-types/:id` | ffi_admin | Update vehicle type |
| DELETE | `/vehicle-types/:id` | ffi_admin | Soft-delete |
| POST | `/consignment/calculate` | ffi_planner, ffi_admin | Run optimization |
| POST | `/consignment/plans` | ffi_planner, ffi_admin | Save plan (draft) |
| GET | `/consignment/plans` | ffi_planner, ffi_admin | List saved plans |
| GET | `/consignment/plans/:id` | ffi_planner, ffi_admin | Get plan details |
| POST | `/consignment/plans/:id/confirm` | ffi_planner, ffi_admin | Confirm → create DO + allocation |

### Confirm Flow
1. Creates delivery order(s) with computed volumeCbm/weightKg
2. Creates allocation(s) to selected transporter
3. Updates plan status to `ordered`

## Frontend UI

### Perencanaan Page — New "Konsinyasi" Tab

**3-Panel Layout:**

**Panel 1 — Product Selector (Left)**
- Category filter dropdown
- Product table: SKU, name, unit size, units/case, case weight
- Quantity input (cases) per row
- Running totals: total cases, total weight kg, total volume CBM

**Panel 2 — Shipment Details (Top-Right)**
- Plant selector (origin)
- Distributor selector (destination)
- Category selector (GT_LAND / GT_SEA / MT / STO)
- "Calculate" button → calls optimization API

**Panel 3 — Recommendations (Bottom-Right)**
- Top 3 vehicle combination cards:
  - Vehicle names + quantities (e.g., "2x Tronton Wingbox + 1x CDD")
  - Total cost IDR (formatted)
  - Weight utilization progress bar
  - Volume utilization progress bar
  - "Select" button
- After selection: "Save as Draft" and "Confirm & Create Order" buttons

### New Master Data Pages (Admin)
- **Master > Products** — CRUD table for product SKUs
- **Master > Vehicle Types** — CRUD table for vehicle types

## Seed Data

### Products (20 SKUs)

**UHT Milk (5):**
| SKU | Name | Unit | Pcs/Case | Case Dimensions (cm) | Case Weight (kg) |
|-----|------|------|----------|----------------------|-------------------|
| UHT-OMG-115-36 | Frisian Flag Omega 115ml | 115ml | 36 | 38x25x16 | 5.0 |
| UHT-OMG-180-36 | Frisian Flag Omega 180ml | 180ml | 36 | 40x27x20 | 7.5 |
| UHT-PF-225-36 | Frisian Flag Purefarm 225ml | 225ml | 36 | 42x28x22 | 9.5 |
| UHT-PF-946-12 | Frisian Flag Purefarm 946ml | 946ml | 12 | 40x30x22 | 12.5 |
| UHT-EN-900-12 | Frisian Flag Energo 900ml | 900ml | 12 | 40x30x22 | 12.0 |

**Condensed Milk (4):**
| SKU | Name | Unit | Pcs/Case | Case Dimensions (cm) | Case Weight (kg) |
|-----|------|------|----------|----------------------|-------------------|
| SCM-CAN-370-48 | Bendera SCM Can 370g | 370g | 48 | 52x39x18 | 20.0 |
| SCM-CAN-490-48 | Bendera SCM Can 490g | 490g | 48 | 52x39x22 | 26.0 |
| SCM-PCH-545-24 | Bendera SCM Pouch 545g | 545g | 24 | 42x32x20 | 14.5 |
| SCM-SAC-38-120 | Bendera SCM Sachet 38g | 38g | 120 | 45x30x22 | 6.0 |

**Powdered Milk (3):**
| SKU | Name | Unit | Pcs/Case | Case Dimensions (cm) | Case Weight (kg) |
|-----|------|------|----------|----------------------|-------------------|
| PWD-FC-400-24 | FF Full Cream Powder 400g | 400g | 24 | 48x36x28 | 11.0 |
| PWD-FC-800-18 | FF Full Cream Powder 800g | 800g | 18 | 52x36x30 | 16.0 |
| PWD-KMP-30-120 | FF Kompleta Sachet 30g | 30g | 120 | 40x28x20 | 5.0 |

**Growing Up Milk (5):**
| SKU | Name | Unit | Pcs/Case | Case Dimensions (cm) | Case Weight (kg) |
|-----|------|------|----------|----------------------|-------------------|
| GUM-PG-200-24 | Primagro 200g | 200g | 24 | 44x32x24 | 6.0 |
| GUM-PG-400-24 | Primagro 400g | 400g | 24 | 48x36x28 | 11.5 |
| GUM-PG-800-12 | Primagro 800g | 800g | 12 | 48x36x24 | 11.0 |
| GUM-PG-1200-8 | Primagro 1200g | 1200g | 8 | 48x36x26 | 11.0 |
| GUM-FF123-400-24 | FF 123 400g | 400g | 24 | 48x36x28 | 11.5 |

**Maternal Milk (3):**
| SKU | Name | Unit | Pcs/Case | Case Dimensions (cm) | Case Weight (kg) |
|-----|------|------|----------|----------------------|-------------------|
| MAT-PM-200-24 | Primamum 200g | 200g | 24 | 44x32x24 | 6.0 |
| MAT-PM-400-24 | Primamum 400g | 400g | 24 | 48x36x28 | 11.5 |
| MAT-PM-800-12 | Primamum 800g | 800g | 12 | 48x36x24 | 11.0 |

### Vehicle Types (10)

| Code | Name | Capacity Kg | Capacity CBM | Dimensions (m) | Cost/Trip IDR | Suitable For |
|------|------|-------------|-------------|----------------|---------------|--------------|
| PICKUP | Pickup (Carry/L300) | 1500 | 2 | 2.5x1.5x1.3 | 500,000 | GT_LAND |
| BLIND_VAN | Blind Van (Gran Max) | 750 | 3 | 2.4x1.4x1.2 | 400,000 | GT_LAND |
| CDE | Colt Diesel Engkel | 2000 | 6 | 3.3x1.8x1.8 | 1,200,000 | GT_LAND, MT |
| CDD | Colt Diesel Double | 4000 | 14 | 4.0x2.0x2.0 | 2,000,000 | GT_LAND, MT |
| CDD_LONG | CDD Long/Jumbo | 6000 | 22 | 6.0x2.2x2.2 | 2,800,000 | GT_LAND, MT, STO |
| FUSO | Fuso Box | 10000 | 28 | 5.5x2.2x2.4 | 4,500,000 | GT_LAND, MT, STO |
| TRONTON | Tronton 3-Axle | 20000 | 45 | 8.0x2.4x2.4 | 7,500,000 | GT_LAND, MT, STO |
| TRONTON_WB | Tronton Wingbox | 20000 | 58 | 9.4x2.4x2.9 | 8,500,000 | GT_LAND, MT, STO |
| CONTAINER_20 | Container 20ft | 25000 | 28 | 5.9x2.35x2.39 | 12,000,000 | GT_SEA |
| CONTAINER_40 | Container 40ft | 26500 | 58 | 12.0x2.35x2.39 | 18,000,000 | GT_SEA |

## Testing Strategy

- Unit tests for the optimization algorithm (weight-limited, volume-limited, mixed scenarios)
- API integration tests for all 14 endpoints
- Seed data verification test

## Roles & Access

| Feature | ffi_admin | ffi_planner | vendor_planner | driver | krani |
|---------|-----------|-------------|----------------|--------|-------|
| Products CRUD | full | read | read | - | - |
| Vehicle Types CRUD | full | read | read | - | - |
| Consignment calculate | yes | yes | - | - | - |
| Consignment plans CRUD | yes | yes | - | - | - |
| Confirm (create DO) | yes | yes | - | - | - |
