# Konsinyasi Wizard Redesign

## Overview

Redesign the Konsinyasi (Consignment Planning) tab from a single-page 2-column layout into a 4-step wizard with a horizontal stepper bar. The Kapasitas tab remains unchanged.

## Approach

**Stepper-based Wizard (Approach A)** — full-width steps with a horizontal stepper bar at the top and Back/Next footer navigation. Each step gets the entire content area.

## Key Decisions

- **Scope**: Konsinyasi tab only (not Kapasitas)
- **Resume behavior**: Always start fresh — no resuming from drafts
- **Steps**: 4-step flow (merging save/confirm into step 3)
- **Stepper**: Clickable for completed steps (allows going back to review/edit)

## Wizard Shell

### Component Structure

```
KonsinyasiTab
└── KonsinyasiWizard
    ├── WizardStepper (horizontal step indicators)
    ├── WizardContent (renders active step component)
    │   ├── StepShipmentDetails
    │   ├── StepProductSelection
    │   ├── StepVehicleRecommendations
    │   └── StepVendorDispatch
    └── WizardFooter (Back/Next buttons)
```

### State Management

Single parent component (`KonsinyasiWizard`) manages all wizard state:

- `currentStep: number` (0-3)
- `completedSteps: Set<number>` — tracks which steps have valid data
- All existing state variables (plantId, distributorId, quantities, etc.) lifted into the wizard component
- Step components receive state + setters as props

### Step Validation

| Transition | Validation Required |
|-----------|-------------------|
| Step 1 → 2 | Plant, distributor, and category must be selected |
| Step 2 → 3 | At least one product with quantity > 0. Triggers `POST /consignment/calculate` |
| Step 3 → 4 | Recommendation selected. Triggers save + confirm (creates DO) |
| Step 4 done | Vendor priorities set + delivery date. Triggers dispatch |

### Next Button Labels

| Step | Label |
|------|-------|
| 1 (Shipment Details) | "Next: Select Products" |
| 2 (Products) | "Calculate Recommendations" |
| 3 (Recommendations) | "Confirm & Create Delivery Order" |
| 4 (Dispatch) | "Confirm & Start Dispatch" |

### Clicking Back / Completed Steps

- Clicking a completed step in the stepper navigates back to it
- If data changes in an earlier step, subsequent steps are invalidated (completedSteps entries removed)
- Specifically: changing plant/distributor/category invalidates steps 2-3; changing products invalidates step 3

## Step Designs

### Step 1 — Shipment Details

Centered form card (`max-w-lg mx-auto`) with 3 Select fields:

1. **Plant (Origin)** — dropdown of all plants
2. **Distributor (Destination)** — dropdown of all distributors
3. **Category** — GT_LAND / GT_SEA / MT / STO

Simple, focused step. Next button disabled until all fields filled.

### Step 2 — Product Selection

Full-width layout:

- **Category filter** dropdown at the top
- **Product table** — full-width, scrollable, same columns as current (Product, Unit, Pcs/Case, Weight, Cases input)
- **Summary cards** — 3-column grid showing Total Cases, Total Weight (kg), Total Volume (CBM)

Next button ("Calculate Recommendations") triggers API call with loading spinner, advances on success.

### Step 3 — Vehicle Recommendations

- **Shipment summary banner** at top showing origin → destination, category, weight/volume/cases
- **3-column grid** of recommendation cards, each showing:
  - Vehicle combination description
  - Total cost (IDR, green highlight)
  - Weight utilization % with colored progress bar
  - Volume utilization % with colored progress bar
  - Selected state (green ring border)
- Next button disabled until recommendation selected
- Next button triggers save-as-draft + confirm in sequence, creating the delivery order

### Step 4 — Vendor Dispatch

Two phases:

**Phase A — Vendor Priority Selection** (before dispatch):
- DO/Plan code banner at top
- For each vehicle slot: card with ordered vendor list, up/down reorder buttons, remove button, add-vendor dropdown
- Delivery date input
- "Confirm & Start Dispatch" button in footer

**Phase B — Dispatch Status Monitoring** (after dispatch started):
- Step content switches to dispatch status view
- Slot-by-slot status with countdowns, skip buttons
- Auto-refetch every 30 seconds
- Stepper and Back button become view-only (plan is in BROADCASTING state)

## File Structure

New files to create:
```
apps/web/src/components/konsinyasi/
├── konsinyasi-wizard.tsx          # Main wizard shell + state
├── wizard-stepper.tsx             # Horizontal step indicator
├── wizard-footer.tsx              # Back/Next footer bar
├── step-shipment-details.tsx      # Step 1
├── step-product-selection.tsx     # Step 2
├── step-vehicle-recommendations.tsx  # Step 3
└── step-vendor-dispatch.tsx       # Step 4
```

Modified files:
```
apps/web/src/pages/perencanaan.tsx  # Replace KonsinyasiTab inline content with <KonsinyasiWizard />
```

## UI Components Used

All from existing shadcn/ui library (no new installations needed):
- Card, Button, Select, Input, Table, Badge, Separator
- Progress bars via Tailwind utility classes (existing pattern)

## Data Flow

No API changes required. All existing endpoints are reused:
- `GET /products`, `GET /plants`, `GET /distributors` — master data
- `POST /consignment/calculate` — triggered on step 2 → 3 transition
- `POST /consignment/plans` + `POST /consignment/plans/:id/confirm` — triggered on step 3 → 4 transition
- `GET /consignment/vendors` — fetched when step 4 mounts
- `POST /consignment/plans/:id/dispatch` — triggered by step 4 action
- `GET /consignment/plans/:id/dispatch-status` — polled in step 4 phase B
- `POST /consignment/plans/:id/slots/:slotIndex/escalate` — manual skip in step 4
