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
    if (aUtil !== bUtil) return bUtil - aUtil;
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
