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
