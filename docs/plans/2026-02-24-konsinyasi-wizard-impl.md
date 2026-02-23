# Konsinyasi Wizard Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign the Konsinyasi tab from a monolithic 2-column page into a 4-step wizard with a horizontal stepper bar and Back/Next navigation.

**Architecture:** Extract the existing `KonsinyasiTab` (lines 535-1274 of `perencanaan.tsx`) into a new `KonsinyasiWizard` component with 4 child step components. The wizard shell manages all state and passes it down as props. No API changes needed — all existing endpoints are reused.

**Tech Stack:** React 18, TanStack Query, Tailwind CSS, shadcn/ui, Lucide icons

---

### Task 1: Create the WizardStepper Component

**Files:**
- Create: `apps/web/src/components/konsinyasi/wizard-stepper.tsx`

**Step 1: Create the stepper component**

```tsx
import { Check } from 'lucide-react';

interface WizardStepperProps {
  currentStep: number;
  completedSteps: Set<number>;
  onStepClick: (step: number) => void;
  disabled?: boolean;
}

const STEPS = [
  { label: 'Shipment Details', shortLabel: 'Shipment' },
  { label: 'Product Selection', shortLabel: 'Products' },
  { label: 'Vehicle Recommendations', shortLabel: 'Vehicle' },
  { label: 'Vendor Dispatch', shortLabel: 'Dispatch' },
];

export function WizardStepper({ currentStep, completedSteps, onStepClick, disabled }: WizardStepperProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b bg-white">
      {STEPS.map((step, index) => {
        const isCompleted = completedSteps.has(index);
        const isActive = currentStep === index;
        const isClickable = isCompleted && !disabled && !isActive;

        return (
          <div key={index} className="flex items-center flex-1">
            <button
              type="button"
              onClick={() => isClickable && onStepClick(index)}
              disabled={!isClickable}
              className={`flex items-center gap-2 transition-colors ${
                isClickable ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
              }`}
            >
              <div
                className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold shrink-0 ${
                  isCompleted
                    ? 'bg-green-600 text-white'
                    : isActive
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-500'
                }`}
              >
                {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
              </div>
              <span
                className={`text-sm hidden sm:inline ${
                  isActive ? 'font-semibold text-blue-600' : isCompleted ? 'text-green-700' : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
            </button>
            {index < STEPS.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-3 ${
                  completedSteps.has(index) ? 'bg-green-400' : 'bg-gray-200'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
```

**Step 2: Verify the file was created**

Run: `ls apps/web/src/components/konsinyasi/wizard-stepper.tsx`
Expected: File exists

**Step 3: Commit**

```bash
git add apps/web/src/components/konsinyasi/wizard-stepper.tsx
git commit -m "feat: add WizardStepper component for konsinyasi wizard"
```

---

### Task 2: Create the WizardFooter Component

**Files:**
- Create: `apps/web/src/components/konsinyasi/wizard-footer.tsx`

**Step 1: Create the footer component**

```tsx
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';

interface WizardFooterProps {
  currentStep: number;
  onBack: () => void;
  onNext: () => void;
  nextDisabled: boolean;
  nextLoading: boolean;
  nextLabel: string;
  showBack: boolean;
}

export function WizardFooter({
  currentStep,
  onBack,
  onNext,
  nextDisabled,
  nextLoading,
  nextLabel,
  showBack,
}: WizardFooterProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t bg-white">
      <div>
        {showBack && (
          <Button variant="outline" onClick={onBack} disabled={nextLoading}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        )}
      </div>
      <Button
        onClick={onNext}
        disabled={nextDisabled || nextLoading}
        className={currentStep === 2 ? 'bg-green-600 hover:bg-green-700' : ''}
      >
        {nextLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Processing...
          </>
        ) : (
          <>
            {nextLabel}
            {currentStep < 3 && <ArrowRight className="ml-2 h-4 w-4" />}
          </>
        )}
      </Button>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/konsinyasi/wizard-footer.tsx
git commit -m "feat: add WizardFooter component for konsinyasi wizard"
```

---

### Task 3: Create Step 1 — StepShipmentDetails

**Files:**
- Create: `apps/web/src/components/konsinyasi/step-shipment-details.tsx`

**Step 1: Create the component**

This component is a centered card with 3 Select fields (plant, distributor, category). It receives the master data and current selections as props.

```tsx
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Truck } from 'lucide-react';

interface Plant {
  id: string;
  code: string;
  name: string;
}

interface Distributor {
  id: string;
  distributorCode: string;
  name: string;
  city: string;
}

interface StepShipmentDetailsProps {
  plantId: string;
  distributorId: string;
  orderCategory: string;
  plants: Plant[];
  distributors: Distributor[];
  onPlantChange: (value: string) => void;
  onDistributorChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
}

export function StepShipmentDetails({
  plantId,
  distributorId,
  orderCategory,
  plants,
  distributors,
  onPlantChange,
  onDistributorChange,
  onCategoryChange,
}: StepShipmentDetailsProps) {
  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Card className="w-full max-w-lg">
        <CardContent className="pt-6 space-y-5">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Truck className="h-5 w-5" />
            Shipment Details
          </h2>

          <div className="space-y-4">
            <div>
              <Label className="text-sm">Plant (Origin)</Label>
              <Select value={plantId} onValueChange={onPlantChange}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select plant" />
                </SelectTrigger>
                <SelectContent>
                  {plants.map((plant) => (
                    <SelectItem key={plant.id} value={plant.id}>
                      {plant.name} ({plant.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm">Distributor (Destination)</Label>
              <Select value={distributorId} onValueChange={onDistributorChange}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select distributor" />
                </SelectTrigger>
                <SelectContent>
                  {distributors.map((dist) => (
                    <SelectItem key={dist.id} value={dist.id}>
                      {dist.name} - {dist.city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm">Category</Label>
              <Select value={orderCategory} onValueChange={onCategoryChange}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GT_LAND">GT Land</SelectItem>
                  <SelectItem value="GT_SEA">GT Sea</SelectItem>
                  <SelectItem value="MT">MT</SelectItem>
                  <SelectItem value="STO">STO</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/konsinyasi/step-shipment-details.tsx
git commit -m "feat: add StepShipmentDetails component"
```

---

### Task 4: Create Step 2 — StepProductSelection

**Files:**
- Create: `apps/web/src/components/konsinyasi/step-product-selection.tsx`

**Step 1: Create the component**

Full-width product table with category filter and running totals. Receives products, quantities, and computed totals as props.

```tsx
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Package } from 'lucide-react';

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitSize: string;
  unitsPerCase: number;
  caseWeightKg: string;
  caseVolumeCbm: string;
}

interface StepProductSelectionProps {
  products: Product[];
  quantities: Record<string, number>;
  selectedCategory: string;
  totalCases: number;
  totalWeight: number;
  totalVolume: number;
  onQuantityChange: (productId: string, quantity: number) => void;
  onCategoryChange: (category: string) => void;
}

const categoryOptions = [
  { value: '', label: 'All Categories' },
  { value: 'uht_milk', label: 'UHT Milk' },
  { value: 'condensed_milk', label: 'Condensed Milk' },
  { value: 'powdered_milk', label: 'Powdered Milk' },
  { value: 'growing_up_milk', label: 'Growing Up Milk' },
  { value: 'maternal_milk', label: 'Maternal Milk' },
];

export function StepProductSelection({
  products,
  quantities,
  selectedCategory,
  totalCases,
  totalWeight,
  totalVolume,
  onQuantityChange,
  onCategoryChange,
}: StepProductSelectionProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Package className="h-5 w-5" />
          Select Products
        </h2>
        <Select
          value={selectedCategory || '_all'}
          onValueChange={(val) => onCategoryChange(val === '_all' ? '' : val)}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter category" />
          </SelectTrigger>
          <SelectContent>
            {categoryOptions.map((opt) => (
              <SelectItem key={opt.value || '_all'} value={opt.value || '_all'}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border bg-white overflow-auto max-h-[500px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[200px]">Product</TableHead>
              <TableHead>Unit</TableHead>
              <TableHead>Pcs/Case</TableHead>
              <TableHead>Wt (kg)</TableHead>
              <TableHead className="min-w-[100px]">Cases</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product) => (
              <TableRow key={product.id}>
                <TableCell>
                  <div className="text-sm font-medium">{product.name}</div>
                  <div className="text-xs text-muted-foreground">{product.sku}</div>
                </TableCell>
                <TableCell className="text-sm">{product.unitSize}</TableCell>
                <TableCell className="text-sm">{product.unitsPerCase}</TableCell>
                <TableCell className="text-sm">{product.caseWeightKg}</TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={0}
                    className="w-20 h-8"
                    value={quantities[product.id] || ''}
                    onChange={(e) => onQuantityChange(product.id, Number(e.target.value) || 0)}
                    placeholder="0"
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-3 pb-3 text-center">
            <p className="text-xs text-muted-foreground">Total Cases</p>
            <p className="text-xl font-bold">{totalCases}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3 text-center">
            <p className="text-xs text-muted-foreground">Total Weight</p>
            <p className="text-xl font-bold">{totalWeight.toFixed(1)} kg</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3 text-center">
            <p className="text-xs text-muted-foreground">Total Volume</p>
            <p className="text-xl font-bold">{totalVolume.toFixed(4)} CBM</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/konsinyasi/step-product-selection.tsx
git commit -m "feat: add StepProductSelection component"
```

---

### Task 5: Create Step 3 — StepVehicleRecommendations

**Files:**
- Create: `apps/web/src/components/konsinyasi/step-vehicle-recommendations.tsx`

**Step 1: Create the component**

Shows a shipment summary banner and 3 recommendation cards. Receives recommendations data, selection state, and plant/distributor names for the summary.

```tsx
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface VehicleAllocation {
  vehicleTypeId: string;
  vehicleTypeCode: string;
  vehicleTypeName: string;
  quantity: number;
  costPerTrip: number;
}

interface OptimizationResult {
  vehicles: VehicleAllocation[];
  totalCostIdr: number;
  totalCapacityKg: number;
  totalCapacityCbm: number;
  weightUtilizationPct: number;
  volumeUtilizationPct: number;
  vehicleCount: number;
}

interface CalculateResponse {
  totalWeightKg: number;
  totalVolumeCbm: number;
  totalCases: number;
  recommendations: OptimizationResult[];
}

interface StepVehicleRecommendationsProps {
  recommendations: CalculateResponse;
  selectedRecIndex: number | null;
  onSelectRecommendation: (index: number) => void;
  plantName: string;
  distributorName: string;
  orderCategory: string;
}

function formatIdr(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount);
}

export function StepVehicleRecommendations({
  recommendations,
  selectedRecIndex,
  onSelectRecommendation,
  plantName,
  distributorName,
  orderCategory,
}: StepVehicleRecommendationsProps) {
  return (
    <div className="space-y-4">
      {/* Shipment Summary Banner */}
      <div className="rounded-md bg-blue-50 border border-blue-200 p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-medium">{plantName}</span>
          <span className="text-muted-foreground">&rarr;</span>
          <span className="font-medium">{distributorName}</span>
          <Badge variant="secondary" className="text-xs">{orderCategory}</Badge>
          <span className="text-muted-foreground">|</span>
          <span>{recommendations.totalCases} Cases</span>
          <span className="text-muted-foreground">|</span>
          <span>{recommendations.totalWeightKg.toFixed(1)} kg</span>
          <span className="text-muted-foreground">|</span>
          <span>{recommendations.totalVolumeCbm.toFixed(4)} CBM</span>
        </div>
      </div>

      <h3 className="text-sm font-semibold">Vehicle Recommendations (Top 3)</h3>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {recommendations.recommendations.map((rec, index) => (
          <Card
            key={index}
            className={`cursor-pointer transition-all ${
              selectedRecIndex === index
                ? 'ring-2 ring-green-500 border-green-500'
                : 'hover:border-green-300'
            }`}
            onClick={() => onSelectRecommendation(index)}
          >
            <CardContent className="pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">
                  {rec.vehicles.map((v) => `${v.quantity}x ${v.vehicleTypeName}`).join(' + ')}
                </div>
                <Badge variant="secondary" className="text-xs">
                  {rec.vehicleCount} vehicle{rec.vehicleCount > 1 ? 's' : ''}
                </Badge>
              </div>
              <div className="text-lg font-bold text-green-700">{formatIdr(rec.totalCostIdr)}</div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Weight Utilization</span>
                  <span>{rec.weightUtilizationPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-gray-100">
                  <div
                    className={`h-2 rounded-full ${
                      rec.weightUtilizationPct > 90
                        ? 'bg-red-500'
                        : rec.weightUtilizationPct > 70
                          ? 'bg-yellow-500'
                          : 'bg-green-500'
                    }`}
                    style={{ width: `${Math.min(rec.weightUtilizationPct, 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Volume Utilization</span>
                  <span>{rec.volumeUtilizationPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-gray-100">
                  <div
                    className={`h-2 rounded-full ${
                      rec.volumeUtilizationPct > 90
                        ? 'bg-red-500'
                        : rec.volumeUtilizationPct > 70
                          ? 'bg-yellow-500'
                          : 'bg-green-500'
                    }`}
                    style={{ width: `${Math.min(rec.volumeUtilizationPct, 100)}%` }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/konsinyasi/step-vehicle-recommendations.tsx
git commit -m "feat: add StepVehicleRecommendations component"
```

---

### Task 6: Create Step 4 — StepVendorDispatch

**Files:**
- Create: `apps/web/src/components/konsinyasi/step-vendor-dispatch.tsx`

**Step 1: Create the component**

This is the most complex step with two phases: vendor priority selection and dispatch status monitoring. It receives all dispatch-related state as props.

```tsx
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface VendorInfo {
  orgId: string;
  orgName: string;
  avgDeliveryHours: number | null;
  completedTrips: number;
}

interface SlotInfo {
  slotIndex: number;
  vehicleTypeName: string;
  vehicleTypeCode: string;
}

interface DispatchSlotEntry {
  id: string;
  slotIndex: number;
  vendorOrgId: string;
  vendorOrgName: string;
  priority: number;
  status: string;
  broadcastOrderId: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  vehicleTypeName: string;
  vehicleTypeCode: string;
}

interface DispatchSlot {
  slotIndex: number;
  vehicleTypeName: string;
  vehicleTypeCode: string;
  entries: DispatchSlotEntry[];
}

interface DispatchStatusResponse {
  planId: string;
  planCode: string;
  planStatus: string;
  slots: DispatchSlot[];
}

interface StepVendorDispatchProps {
  // Phase A: Vendor selection
  slots: SlotInfo[];
  vendors: VendorInfo[];
  vendorPriorities: Record<number, string[]>;
  dispatchDate: string;
  onMoveVendor: (slotIndex: number, fromIndex: number, direction: 'up' | 'down') => void;
  onToggleVendor: (slotIndex: number, vendorOrgId: string) => void;
  onDispatchDateChange: (date: string) => void;
  // Phase B: Dispatch status
  showDispatchStatus: boolean;
  dispatchStatus: DispatchStatusResponse | undefined;
  onEscalate: (slotIndex: number) => void;
  escalatePending: boolean;
  savedPlanId: string | null;
}

function getTimeRemaining(expiresAt: string | null) {
  if (!expiresAt) return '';
  const remaining = new Date(expiresAt).getTime() - Date.now();
  if (remaining <= 0) return 'Expired';
  const minutes = Math.floor(remaining / 60000);
  return `${minutes} min`;
}

export function StepVendorDispatch({
  slots,
  vendors,
  vendorPriorities,
  dispatchDate,
  onMoveVendor,
  onToggleVendor,
  onDispatchDateChange,
  showDispatchStatus,
  dispatchStatus,
  onEscalate,
  escalatePending,
  savedPlanId,
}: StepVendorDispatchProps) {
  // Phase B: Dispatch Status Monitoring
  if (showDispatchStatus && dispatchStatus) {
    return (
      <div className="space-y-4">
        <div className="rounded-md bg-blue-50 border border-blue-200 p-3">
          <div className="text-sm">
            <span className="font-medium">Plan: {dispatchStatus.planCode}</span>
            <Badge variant="secondary" className="ml-2 text-xs">{dispatchStatus.planStatus}</Badge>
          </div>
        </div>

        <h3 className="text-sm font-semibold">Dispatch Status</h3>

        {dispatchStatus.slots.map((slot) => {
          const confirmedEntry = slot.entries.find((e) => e.status === 'confirmed');
          return (
            <Card key={slot.slotIndex}>
              <CardContent className="pt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">
                    Slot {slot.slotIndex + 1}: {slot.vehicleTypeName}
                  </span>
                  {confirmedEntry && (
                    <Badge className="bg-green-100 text-green-800 text-xs">Confirmed</Badge>
                  )}
                </div>
                <div className="space-y-1">
                  {slot.entries.map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between rounded px-2 py-1.5 text-sm ${
                        entry.status === 'active'
                          ? 'bg-blue-50 border border-blue-200'
                          : entry.status === 'confirmed'
                            ? 'bg-green-50 border border-green-200'
                            : entry.status === 'expired' || entry.status === 'skipped'
                              ? 'bg-gray-50 line-through text-muted-foreground'
                              : 'bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold w-5">{entry.priority}</span>
                        <span>{entry.vendorOrgName}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {entry.status === 'active' && (
                          <>
                            <span className="text-xs text-blue-600">
                              {getTimeRemaining(entry.expiresAt)}
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-xs px-2"
                              onClick={() => onEscalate(slot.slotIndex)}
                              disabled={escalatePending}
                            >
                              Skip
                            </Button>
                          </>
                        )}
                        {entry.status === 'confirmed' && (
                          <span className="text-xs text-green-600">Confirmed</span>
                        )}
                        {entry.status === 'pending' && (
                          <span className="text-xs text-muted-foreground">Pending</span>
                        )}
                        {entry.status === 'expired' && (
                          <span className="text-xs text-muted-foreground">Expired</span>
                        )}
                        {entry.status === 'skipped' && (
                          <span className="text-xs text-muted-foreground">Skipped</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  }

  // Phase A: Vendor Priority Selection
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Dispatch to Vendors</h3>
      <p className="text-xs text-muted-foreground">
        Set vendor priority for each vehicle slot. The order will go to the first vendor; if they
        don't confirm within 1 hour, it auto-escalates to the next.
      </p>

      {slots.map((slot) => (
        <Card key={slot.slotIndex}>
          <CardContent className="pt-4 space-y-2">
            <div className="text-sm font-medium">
              Slot {slot.slotIndex + 1}: {slot.vehicleTypeName}
            </div>
            <div className="space-y-1">
              {(vendorPriorities[slot.slotIndex] || []).map((vendorId, idx) => {
                const vendor = vendors.find((v) => v.orgId === vendorId);
                if (!vendor) return null;
                return (
                  <div
                    key={vendorId}
                    className="flex items-center justify-between bg-gray-50 rounded px-2 py-1.5 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-muted-foreground w-5">{idx + 1}</span>
                      <span>{vendor.orgName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {vendor.avgDeliveryHours ? `${vendor.avgDeliveryHours}h avg` : 'No data'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        ({vendor.completedTrips} trips)
                      </span>
                      <div className="flex gap-0.5">
                        <button
                          onClick={() => onMoveVendor(slot.slotIndex, idx, 'up')}
                          disabled={idx === 0}
                          className="text-xs px-1 py-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                        >
                          ▲
                        </button>
                        <button
                          onClick={() => onMoveVendor(slot.slotIndex, idx, 'down')}
                          disabled={idx === (vendorPriorities[slot.slotIndex]?.length || 0) - 1}
                          className="text-xs px-1 py-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                        >
                          ▼
                        </button>
                        <button
                          onClick={() => onToggleVendor(slot.slotIndex, vendorId)}
                          className="text-xs px-1 py-0.5 rounded hover:bg-red-100 text-red-500"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {vendors.filter((v) => !(vendorPriorities[slot.slotIndex] || []).includes(v.orgId))
              .length > 0 && (
              <Select value="" onValueChange={(val) => onToggleVendor(slot.slotIndex, val)}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="+ Add vendor" />
                </SelectTrigger>
                <SelectContent>
                  {vendors
                    .filter((v) => !(vendorPriorities[slot.slotIndex] || []).includes(v.orgId))
                    .map((v) => (
                      <SelectItem key={v.orgId} value={v.orgId}>
                        {v.orgName} ({v.avgDeliveryHours ? `${v.avgDeliveryHours}h` : 'No data'})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
          </CardContent>
        </Card>
      ))}

      <div>
        <Label className="text-sm">Delivery Date</Label>
        <Input
          type="date"
          value={dispatchDate}
          onChange={(e) => onDispatchDateChange(e.target.value)}
          className="w-48 mt-1"
        />
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/konsinyasi/step-vendor-dispatch.tsx
git commit -m "feat: add StepVendorDispatch component"
```

---

### Task 7: Create the KonsinyasiWizard Shell

**Files:**
- Create: `apps/web/src/components/konsinyasi/konsinyasi-wizard.tsx`

**Step 1: Create the wizard shell**

This is the main orchestrating component. It holds all state, queries, mutations, and renders the stepper + active step + footer. It's essentially a restructured version of the current `KonsinyasiTab` function (lines 535-1274 of `perencanaan.tsx`).

```tsx
import { useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { WizardStepper } from './wizard-stepper';
import { WizardFooter } from './wizard-footer';
import { StepShipmentDetails } from './step-shipment-details';
import { StepProductSelection } from './step-product-selection';
import { StepVehicleRecommendations } from './step-vehicle-recommendations';
import { StepVendorDispatch } from './step-vendor-dispatch';

// --- Types (copied from perencanaan.tsx, lines 103-192) ---

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitSize: string;
  unitsPerCase: number;
  caseWeightKg: string;
  caseVolumeCbm: string;
}

interface Plant {
  id: string;
  code: string;
  name: string;
}

interface Distributor {
  id: string;
  distributorCode: string;
  name: string;
  city: string;
}

interface VehicleAllocation {
  vehicleTypeId: string;
  vehicleTypeCode: string;
  vehicleTypeName: string;
  quantity: number;
  costPerTrip: number;
}

interface OptimizationResult {
  vehicles: VehicleAllocation[];
  totalCostIdr: number;
  totalCapacityKg: number;
  totalCapacityCbm: number;
  weightUtilizationPct: number;
  volumeUtilizationPct: number;
  vehicleCount: number;
}

interface CalculateResponse {
  totalWeightKg: number;
  totalVolumeCbm: number;
  totalCases: number;
  recommendations: OptimizationResult[];
}

interface VendorInfo {
  orgId: string;
  orgName: string;
  avgDeliveryHours: number | null;
  completedTrips: number;
}

interface DispatchSlotEntry {
  id: string;
  slotIndex: number;
  vendorOrgId: string;
  vendorOrgName: string;
  priority: number;
  status: string;
  broadcastOrderId: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  vehicleTypeName: string;
  vehicleTypeCode: string;
}

interface DispatchSlot {
  slotIndex: number;
  vehicleTypeName: string;
  vehicleTypeCode: string;
  entries: DispatchSlotEntry[];
}

interface DispatchStatusResponse {
  planId: string;
  planCode: string;
  planStatus: string;
  slots: DispatchSlot[];
}

interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

// --- Wizard Component ---

export function KonsinyasiWizard() {
  const queryClient = useQueryClient();

  // Wizard navigation state
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  // Step 1: Shipment details
  const [plantId, setPlantId] = useState('');
  const [distributorId, setDistributorId] = useState('');
  const [orderCategory, setOrderCategory] = useState('GT_LAND');

  // Step 2: Product selection
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  // Step 3: Recommendations
  const [recommendations, setRecommendations] = useState<CalculateResponse | null>(null);
  const [selectedRecIndex, setSelectedRecIndex] = useState<number | null>(null);

  // Step 4: Dispatch
  const [savedPlanId, setSavedPlanId] = useState<string | null>(null);
  const [vendorPriorities, setVendorPriorities] = useState<Record<number, string[]>>({});
  const [showDispatchStatus, setShowDispatchStatus] = useState(false);
  const [dispatchDate, setDispatchDate] = useState(new Date().toISOString().split('T')[0]);

  // --- Queries ---

  const { data: productsData } = useQuery({
    queryKey: ['products', { category: selectedCategory }],
    queryFn: () =>
      api.get<PaginatedResponse<Product>>(
        `/products?limit=100${selectedCategory ? `&category=${selectedCategory}` : ''}`
      ),
  });

  const { data: plantsData } = useQuery({
    queryKey: ['plants-list'],
    queryFn: () => api.get<PaginatedResponse<Plant>>('/plants?limit=100'),
  });

  const { data: distributorsData } = useQuery({
    queryKey: ['distributors-list'],
    queryFn: () => api.get<PaginatedResponse<Distributor>>('/distributors?limit=100'),
  });

  const { data: vendorsData } = useQuery({
    queryKey: ['consignment-vendors'],
    queryFn: () => api.get<VendorInfo[]>('/consignment/vendors'),
    enabled: currentStep === 3,
  });

  const { data: dispatchStatus, refetch: refetchDispatchStatus } = useQuery({
    queryKey: ['dispatch-status', savedPlanId],
    queryFn: () =>
      api.get<DispatchStatusResponse>(`/consignment/plans/${savedPlanId}/dispatch-status`),
    enabled: showDispatchStatus && !!savedPlanId,
    refetchInterval: 30000,
  });

  // --- Mutations ---

  const calculateMutation = useMutation({
    mutationFn: (data: {
      items: { productId: string; caseQuantity: number }[];
      plantId: string;
      distributorId: string;
      category: string;
    }) => api.post<CalculateResponse>('/consignment/calculate', data),
    onSuccess: (data) => {
      setRecommendations(data);
      setSelectedRecIndex(null);
      setSavedPlanId(null);
      markStepCompleted(1);
      setCurrentStep(2);
    },
  });

  const savePlanMutation = useMutation({
    mutationFn: (data: {
      plantId: string;
      distributorId: string;
      category: string;
      items: { productId: string; caseQuantity: number }[];
      selectedRecommendationIndex: number;
    }) => api.post<{ id: string; planCode: string }>('/consignment/plans', data),
    onSuccess: (data) => {
      setSavedPlanId(data.id);
      // Now confirm immediately
      confirmMutation.mutate(data.id);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (planId: string) =>
      api.post<{ deliveryOrder: { doNumber: string }; planCode: string; status: string }>(
        `/consignment/plans/${planId}/confirm`,
        {}
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
      markStepCompleted(2);
      setCurrentStep(3);
      // Initialize vendor priorities when moving to step 4
      initVendorPriorities();
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (data: {
      planId: string;
      deliveryDate: string;
      vendorPriorities: Array<{ slotIndex: number; vendors: string[] }>;
    }) =>
      api.post(`/consignment/plans/${data.planId}/dispatch`, {
        deliveryDate: data.deliveryDate,
        vendorPriorities: data.vendorPriorities,
      }),
    onSuccess: () => {
      setShowDispatchStatus(true);
      markStepCompleted(3);
      queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
    },
  });

  const escalateMutation = useMutation({
    mutationFn: (data: { planId: string; slotIndex: number }) =>
      api.post(`/consignment/plans/${data.planId}/slots/${data.slotIndex}/escalate`, {}),
    onSuccess: () => {
      refetchDispatchStatus();
    },
  });

  // --- Derived values ---

  const products = productsData?.data || [];
  const plants = plantsData?.data || [];
  const distributors = distributorsData?.data || [];
  const vendors = vendorsData || [];

  const selectedItems = Object.entries(quantities)
    .filter(([, qty]) => qty > 0)
    .map(([productId, caseQuantity]) => ({ productId, caseQuantity }));

  const totalCases = selectedItems.reduce((sum, item) => sum + item.caseQuantity, 0);
  const totalWeight = selectedItems.reduce((sum, item) => {
    const p = products.find((pr) => pr.id === item.productId);
    return sum + (p ? item.caseQuantity * Number(p.caseWeightKg) : 0);
  }, 0);
  const totalVolume = selectedItems.reduce((sum, item) => {
    const p = products.find((pr) => pr.id === item.productId);
    return sum + (p ? item.caseQuantity * Number(p.caseVolumeCbm) : 0);
  }, 0);

  const plantName = useMemo(
    () => plants.find((p) => p.id === plantId)?.name || '',
    [plants, plantId]
  );
  const distributorName = useMemo(
    () => distributors.find((d) => d.id === distributorId)?.name || '',
    [distributors, distributorId]
  );

  // --- Helpers ---

  const markStepCompleted = useCallback((step: number) => {
    setCompletedSteps((prev) => new Set([...prev, step]));
  }, []);

  const invalidateStepsFrom = useCallback((fromStep: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      for (let i = fromStep; i <= 3; i++) next.delete(i);
      return next;
    });
    // Clear downstream state
    if (fromStep <= 1) {
      setRecommendations(null);
      setSelectedRecIndex(null);
      setSavedPlanId(null);
    }
    if (fromStep <= 2) {
      setSelectedRecIndex(null);
      setSavedPlanId(null);
    }
  }, []);

  const getSlots = useCallback(() => {
    if (!recommendations || selectedRecIndex === null) return [];
    const rec = recommendations.recommendations[selectedRecIndex];
    const result: Array<{ slotIndex: number; vehicleTypeName: string; vehicleTypeCode: string }> =
      [];
    let idx = 0;
    for (const v of rec.vehicles) {
      for (let i = 0; i < v.quantity; i++) {
        result.push({
          slotIndex: idx,
          vehicleTypeName: v.vehicleTypeName,
          vehicleTypeCode: v.vehicleTypeCode,
        });
        idx++;
      }
    }
    return result;
  }, [recommendations, selectedRecIndex]);

  const initVendorPriorities = useCallback(() => {
    const slots = getSlots();
    const defaultOrder = [...vendors]
      .sort((a, b) => {
        if (a.avgDeliveryHours === null && b.avgDeliveryHours === null) return 0;
        if (a.avgDeliveryHours === null) return 1;
        if (b.avgDeliveryHours === null) return -1;
        return a.avgDeliveryHours - b.avgDeliveryHours;
      })
      .map((v) => v.orgId);
    const priorities: Record<number, string[]> = {};
    for (const slot of slots) {
      priorities[slot.slotIndex] = [...defaultOrder];
    }
    setVendorPriorities(priorities);
  }, [getSlots, vendors]);

  const handleMoveVendor = (slotIndex: number, fromIndex: number, direction: 'up' | 'down') => {
    setVendorPriorities((prev) => {
      const list = [...(prev[slotIndex] || [])];
      const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
      if (toIndex < 0 || toIndex >= list.length) return prev;
      [list[fromIndex], list[toIndex]] = [list[toIndex], list[fromIndex]];
      return { ...prev, [slotIndex]: list };
    });
  };

  const handleToggleVendor = (slotIndex: number, vendorOrgId: string) => {
    setVendorPriorities((prev) => {
      const list = prev[slotIndex] || [];
      if (list.includes(vendorOrgId)) {
        return { ...prev, [slotIndex]: list.filter((id) => id !== vendorOrgId) };
      } else {
        return { ...prev, [slotIndex]: [...list, vendorOrgId] };
      }
    });
  };

  // --- Step navigation ---

  const handleStepClick = (step: number) => {
    if (completedSteps.has(step) && step !== currentStep) {
      setCurrentStep(step);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) setCurrentStep(currentStep - 1);
  };

  const handleNext = () => {
    switch (currentStep) {
      case 0: // Shipment Details → Products
        if (plantId && distributorId && orderCategory) {
          markStepCompleted(0);
          setCurrentStep(1);
        }
        break;
      case 1: // Products → Calculate Recommendations
        if (selectedItems.length > 0) {
          calculateMutation.mutate({
            items: selectedItems,
            plantId,
            distributorId,
            category: orderCategory,
          });
        }
        break;
      case 2: // Recommendations → Confirm & Create DO
        if (selectedRecIndex !== null) {
          savePlanMutation.mutate({
            plantId,
            distributorId,
            category: orderCategory,
            items: selectedItems,
            selectedRecommendationIndex: selectedRecIndex,
          });
        }
        break;
      case 3: // Dispatch
        if (savedPlanId) {
          const priorities = Object.entries(vendorPriorities)
            .filter(([, vList]) => vList.length > 0)
            .map(([slotIndex, vendorList]) => ({
              slotIndex: Number(slotIndex),
              vendors: vendorList,
            }));
          dispatchMutation.mutate({
            planId: savedPlanId,
            deliveryDate: dispatchDate,
            vendorPriorities: priorities,
          });
        }
        break;
    }
  };

  // --- Invalidation on changes ---

  const handlePlantChange = (value: string) => {
    setPlantId(value);
    invalidateStepsFrom(1);
  };

  const handleDistributorChange = (value: string) => {
    setDistributorId(value);
    invalidateStepsFrom(1);
  };

  const handleCategoryChange = (value: string) => {
    setOrderCategory(value);
    invalidateStepsFrom(1);
  };

  const handleQuantityChange = (productId: string, quantity: number) => {
    setQuantities((prev) => ({ ...prev, [productId]: quantity }));
    invalidateStepsFrom(2);
  };

  // --- Next button config ---

  const nextConfig = useMemo(() => {
    switch (currentStep) {
      case 0:
        return {
          label: 'Next: Select Products',
          disabled: !plantId || !distributorId || !orderCategory,
          loading: false,
        };
      case 1:
        return {
          label: 'Calculate Recommendations',
          disabled: selectedItems.length === 0,
          loading: calculateMutation.isPending,
        };
      case 2:
        return {
          label: 'Confirm & Create Delivery Order',
          disabled: selectedRecIndex === null,
          loading: savePlanMutation.isPending || confirmMutation.isPending,
        };
      case 3:
        return {
          label: 'Confirm & Start Dispatch',
          disabled:
            showDispatchStatus ||
            Object.values(vendorPriorities).some((list) => list.length === 0),
          loading: dispatchMutation.isPending,
        };
      default:
        return { label: 'Next', disabled: true, loading: false };
    }
  }, [
    currentStep,
    plantId,
    distributorId,
    orderCategory,
    selectedItems.length,
    calculateMutation.isPending,
    selectedRecIndex,
    savePlanMutation.isPending,
    confirmMutation.isPending,
    showDispatchStatus,
    vendorPriorities,
    dispatchMutation.isPending,
  ]);

  // --- Render ---

  return (
    <div className="mt-4 flex flex-col border rounded-lg bg-white overflow-hidden">
      <WizardStepper
        currentStep={currentStep}
        completedSteps={completedSteps}
        onStepClick={handleStepClick}
        disabled={showDispatchStatus}
      />

      <div className="flex-1 p-6 min-h-[500px]">
        {currentStep === 0 && (
          <StepShipmentDetails
            plantId={plantId}
            distributorId={distributorId}
            orderCategory={orderCategory}
            plants={plants}
            distributors={distributors}
            onPlantChange={handlePlantChange}
            onDistributorChange={handleDistributorChange}
            onCategoryChange={handleCategoryChange}
          />
        )}

        {currentStep === 1 && (
          <StepProductSelection
            products={products}
            quantities={quantities}
            selectedCategory={selectedCategory}
            totalCases={totalCases}
            totalWeight={totalWeight}
            totalVolume={totalVolume}
            onQuantityChange={handleQuantityChange}
            onCategoryChange={setSelectedCategory}
          />
        )}

        {currentStep === 2 && recommendations && (
          <StepVehicleRecommendations
            recommendations={recommendations}
            selectedRecIndex={selectedRecIndex}
            onSelectRecommendation={setSelectedRecIndex}
            plantName={plantName}
            distributorName={distributorName}
            orderCategory={orderCategory}
          />
        )}

        {currentStep === 3 && (
          <StepVendorDispatch
            slots={getSlots()}
            vendors={vendors}
            vendorPriorities={vendorPriorities}
            dispatchDate={dispatchDate}
            onMoveVendor={handleMoveVendor}
            onToggleVendor={handleToggleVendor}
            onDispatchDateChange={setDispatchDate}
            showDispatchStatus={showDispatchStatus}
            dispatchStatus={dispatchStatus}
            onEscalate={(slotIndex) => {
              if (savedPlanId) {
                escalateMutation.mutate({ planId: savedPlanId, slotIndex });
              }
            }}
            escalatePending={escalateMutation.isPending}
            savedPlanId={savedPlanId}
          />
        )}
      </div>

      {!showDispatchStatus && (
        <WizardFooter
          currentStep={currentStep}
          onBack={handleBack}
          onNext={handleNext}
          nextDisabled={nextConfig.disabled}
          nextLoading={nextConfig.loading}
          nextLabel={nextConfig.label}
          showBack={currentStep > 0}
        />
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/konsinyasi/konsinyasi-wizard.tsx
git commit -m "feat: add KonsinyasiWizard shell component with all state management"
```

---

### Task 8: Wire the Wizard into Perencanaan Page

**Files:**
- Modify: `apps/web/src/pages/perencanaan.tsx`

**Step 1: Replace KonsinyasiTab with the wizard**

In `perencanaan.tsx`, make these changes:

1. Add import at the top:
```tsx
import { KonsinyasiWizard } from '@/components/konsinyasi/konsinyasi-wizard';
```

2. Replace the `KonsinyasiTab` function (lines 535-1274) with a simple wrapper:
```tsx
function KonsinyasiTab() {
  return <KonsinyasiWizard />;
}
```

3. Remove the now-unused imports that were only used by the old `KonsinyasiTab`:
   - Remove `Calculator`, `Package`, `Radio`, `Truck as TruckIcon` from lucide-react imports (keep `ClipboardList`, `CheckSquare`, `AlertTriangle`, `Truck` for KapasitasTab)
   - Remove the Konsinyasi type definitions that are now in the wizard file (lines 103-192: `Product`, `Plant`, `Distributor`, `VehicleAllocation`, `OptimizationResult`, `CalculateResponse`, `VendorInfo`, `DispatchSlotEntry`, `DispatchSlot`, `DispatchStatusResponse`). Keep `PaginatedResponse` since KapasitasTab might use it indirectly through the API.

**Step 2: Verify the app compiles**

Run: `cd /Users/rajusingh/personal/frisianflag && bun run --filter web build 2>&1 | tail -20`
Expected: Build succeeds (or at least no TypeScript errors related to our changes)

**Step 3: Commit**

```bash
git add apps/web/src/pages/perencanaan.tsx
git commit -m "feat: replace KonsinyasiTab with wizard component"
```

---

### Task 9: Verify & Fix — Manual Testing

**Step 1: Check if the app is already running**

Run: `lsof -i :5173 -i :3000 2>/dev/null | head -5`

**Step 2: Start the app if not running**

Run: `cd /Users/rajusingh/personal/frisianflag && bun run dev`

**Step 3: Test the wizard flow**

Open http://localhost:5173 and navigate to Perencanaan → Konsinyasi tab. Verify:

1. Stepper bar shows 4 steps, step 1 is active
2. Step 1 shows centered card with 3 dropdowns
3. Filling all 3 fields enables the "Next: Select Products" button
4. Step 2 shows full-width product table with running totals
5. Adding products enables "Calculate Recommendations" button
6. Step 3 shows summary banner + 3 recommendation cards
7. Selecting a card + clicking "Confirm & Create DO" creates the order and advances to step 4
8. Step 4 shows vendor priority lists per slot
9. Clicking completed steps in stepper navigates back

**Step 4: Fix any issues found during manual testing**

**Step 5: Final commit if any fixes were needed**

```bash
git add -A
git commit -m "fix: address issues found during wizard manual testing"
```
