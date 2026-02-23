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
