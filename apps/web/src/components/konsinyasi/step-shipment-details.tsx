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
