import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import {
  Calculator,
  ClipboardList,
  CheckSquare,
  AlertTriangle,
  Package,
  Radio,
  Truck,
  Truck as TruckIcon,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types (Kapasitas)
// ---------------------------------------------------------------------------

interface VendorDay {
  date: string;
  allocationCount: number;
  allocatedCbm: number;
}

interface Vendor {
  orgId: string;
  orgName: string;
  totalCapacityCbm: number;
  days: VendorDay[];
}

interface PerencanaanResponse {
  summary: {
    totalDOs: number;
    allocated: number;
    unallocated: number;
    vehiclesAssigned: number;
    vehiclesTotal: number;
  };
  vendors: Vendor[];
}

interface DetailDO {
  deliveryOrderId: string;
  doNumber: string;
  distributorName: string | null;
  volumeCbm: string | null;
  weightKg: string | null;
  category: string;
  allocationStatus: string;
}

interface DetailVehicle {
  id: string;
  plateNumber: string;
  type: string | null;
  capacityCbm: string | null;
  status: 'assigned' | 'available';
}

interface PerencanaanDetailResponse {
  deliveryOrders: DetailDO[];
  vehicles: DetailVehicle[];
  summary: {
    totalCapacityCbm: number;
    allocatedCbm: number;
    remainingCbm: number;
  };
}

// ---------------------------------------------------------------------------
// Types (Konsinyasi)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getMonday(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  return date;
}

function getSunday(monday: Date): Date {
  const date = new Date(monday);
  date.setDate(date.getDate() + 6);
  return date;
}

function formatDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
}

function getCellColor(allocated: number, total: number): string {
  if (total <= 0) return '';
  const ratio = allocated / total;
  if (ratio > 0.9) return 'bg-red-100';
  if (ratio > 0.7) return 'bg-yellow-100';
  return 'bg-green-100';
}

// ---------------------------------------------------------------------------
// KapasitasTab
// ---------------------------------------------------------------------------

function KapasitasTab() {
  const today = new Date();
  const monday = getMonday(today);
  const sunday = getSunday(monday);

  const [startDate, setStartDate] = useState(formatDate(monday));
  const [endDate, setEndDate] = useState(formatDate(sunday));

  // Sheet / detail panel state
  const [selectedCell, setSelectedCell] = useState<{
    orgId: string;
    orgName: string;
    date: string;
  } | null>(null);

  // Main data query
  const { data, isLoading } = useQuery({
    queryKey: ['perencanaan', { startDate, endDate }],
    queryFn: () =>
      api.get<PerencanaanResponse>(
        `/perencanaan?startDate=${startDate}&endDate=${endDate}`
      ),
  });

  // Detail query (only when a cell is selected)
  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['perencanaan-detail', selectedCell?.orgId, selectedCell?.date],
    queryFn: () =>
      api.get<PerencanaanDetailResponse>(
        `/perencanaan/${selectedCell!.orgId}/details?date=${selectedCell!.date}`
      ),
    enabled: !!selectedCell,
  });

  const summary = data?.summary || {
    totalDOs: 0,
    allocated: 0,
    unallocated: 0,
    vehiclesAssigned: 0,
    vehiclesTotal: 0,
  };
  const vendors = data?.vendors || [];

  // Collect all unique dates across vendors for column headers
  const allDates = useMemo(() => {
    const dateSet = new Set<string>();
    vendors.forEach((v) => v.days.forEach((d) => dateSet.add(d.date)));
    return Array.from(dateSet).sort();
  }, [vendors]);

  return (
    <>
      {/* Date range */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">Start Date:</Label>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-44"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">End Date:</Label>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-44"
          />
        </div>
      </div>

      {/* Summary bar */}
      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-blue-100 p-2">
              <ClipboardList className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total DOs</p>
              <p className="text-2xl font-bold">{summary.totalDOs}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-green-100 p-2">
              <CheckSquare className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Allocated</p>
              <p className="text-2xl font-bold">{summary.allocated}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-yellow-100 p-2">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Unallocated</p>
              <p className="text-2xl font-bold">{summary.unallocated}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-purple-100 p-2">
              <Truck className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Vehicles</p>
              <p className="text-2xl font-bold">
                {summary.vehiclesAssigned} of {summary.vehiclesTotal} assigned
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Capacity grid */}
      <div className="rounded-md border bg-white overflow-x-auto">
        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground">Loading...</div>
        ) : vendors.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No vendor data found for selected range
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 bg-white z-10 min-w-[180px]">
                  Vendor
                </TableHead>
                {allDates.map((date) => (
                  <TableHead key={date} className="text-center min-w-[120px]">
                    {formatShortDate(date)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendors.map((vendor) => {
                const dayMap = new Map(vendor.days.map((d) => [d.date, d]));
                return (
                  <TableRow key={vendor.orgId}>
                    <TableCell className="sticky left-0 bg-white z-10 font-medium">
                      {vendor.orgName}
                    </TableCell>
                    {allDates.map((date) => {
                      const day = dayMap.get(date);
                      const count = day?.allocationCount || 0;
                      const cbm = day?.allocatedCbm || 0;
                      const cellColor = getCellColor(cbm, vendor.totalCapacityCbm);

                      return (
                        <TableCell
                          key={date}
                          className={`text-center cursor-pointer hover:opacity-80 transition-opacity ${cellColor}`}
                          onClick={() =>
                            setSelectedCell({
                              orgId: vendor.orgId,
                              orgName: vendor.orgName,
                              date,
                            })
                          }
                        >
                          <div className="text-sm font-medium">{count} DOs</div>
                          <div className="text-xs text-muted-foreground">
                            {Number(cbm).toFixed(1)} CBM
                          </div>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Detail panel (Sheet) */}
      <Sheet
        open={!!selectedCell}
        onOpenChange={(open) => {
          if (!open) setSelectedCell(null);
        }}
      >
        <SheetContent side="right" className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>
              {selectedCell?.orgName} - {selectedCell?.date}
            </SheetTitle>
            <SheetDescription>Allocation details for this vendor and date</SheetDescription>
          </SheetHeader>

          {detailLoading ? (
            <div className="py-8 text-center text-muted-foreground">Loading details...</div>
          ) : detailData ? (
            <div className="space-y-6 mt-6">
              {/* Capacity summary */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Capacity Summary</h3>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div className="rounded border p-2 text-center">
                    <p className="text-muted-foreground">Total</p>
                    <p className="font-bold">{detailData.summary.totalCapacityCbm} CBM</p>
                  </div>
                  <div className="rounded border p-2 text-center">
                    <p className="text-muted-foreground">Allocated</p>
                    <p className="font-bold">{detailData.summary.allocatedCbm} CBM</p>
                  </div>
                  <div className="rounded border p-2 text-center">
                    <p className="text-muted-foreground">Remaining</p>
                    <p className="font-bold">{detailData.summary.remainingCbm} CBM</p>
                  </div>
                </div>
              </div>

              {/* Delivery Orders */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">
                  Delivery Orders ({detailData.deliveryOrders.length})
                </h3>
                {detailData.deliveryOrders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No delivery orders</p>
                ) : (
                  <div className="space-y-2">
                    {detailData.deliveryOrders.map((doItem) => (
                      <div
                        key={doItem.deliveryOrderId}
                        className="rounded border p-3 text-sm space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{doItem.doNumber}</span>
                          <Badge variant="secondary" className="text-xs">
                            {doItem.allocationStatus}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground">
                          {doItem.distributorName || '-'} | {doItem.volumeCbm || '-'} CBM |{' '}
                          {doItem.weightKg || '-'} KG
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Vehicles */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">
                  Vehicles ({detailData.vehicles.length})
                </h3>
                {detailData.vehicles.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No vehicles</p>
                ) : (
                  <div className="space-y-2">
                    {detailData.vehicles.map((vehicle) => (
                      <div
                        key={vehicle.id}
                        className="rounded border p-3 text-sm flex items-center justify-between"
                      >
                        <div>
                          <span className="font-medium">{vehicle.plateNumber}</span>
                          <span className="text-muted-foreground ml-2">
                            {vehicle.type || '-'} | {vehicle.capacityCbm || '-'} CBM
                          </span>
                        </div>
                        <Badge
                          variant="secondary"
                          className={
                            vehicle.status === 'assigned'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-green-100 text-green-800'
                          }
                        >
                          {vehicle.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------------
// KonsinyasiTab
// ---------------------------------------------------------------------------

function KonsinyasiTab() {
  const queryClient = useQueryClient();

  // State
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [plantId, setPlantId] = useState('');
  const [distributorId, setDistributorId] = useState('');
  const [orderCategory, setOrderCategory] = useState('GT_LAND');
  const [recommendations, setRecommendations] = useState<CalculateResponse | null>(null);
  const [selectedRecIndex, setSelectedRecIndex] = useState<number | null>(null);
  const [savedPlanId, setSavedPlanId] = useState<string | null>(null);
  const [broadcastDate, setBroadcastDate] = useState(new Date().toISOString().split('T')[0]);
  const [showBroadcastSuccess, setShowBroadcastSuccess] = useState(false);
  const [showVendorSelection, setShowVendorSelection] = useState(false);
  const [vendorPriorities, setVendorPriorities] = useState<Record<number, string[]>>({});
  const [showDispatchStatus, setShowDispatchStatus] = useState(false);
  const [dispatchDate, setDispatchDate] = useState(new Date().toISOString().split('T')[0]);

  // Queries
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
    enabled: showVendorSelection,
  });

  const { data: dispatchStatus, refetch: refetchDispatchStatus } = useQuery({
    queryKey: ['dispatch-status', savedPlanId],
    queryFn: () => api.get<DispatchStatusResponse>(`/consignment/plans/${savedPlanId}/dispatch-status`),
    enabled: showDispatchStatus && !!savedPlanId,
    refetchInterval: 30000,
  });

  // Mutations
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
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (planId: string) =>
      api.post<{ deliveryOrder: { doNumber: string }; planCode: string; status: string }>(
        `/consignment/plans/${planId}/confirm`,
        {}
      ),
    onSuccess: () => {
      setShowBroadcastSuccess(false);
      queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
    },
  });

  const broadcastMutation = useMutation({
    mutationFn: (data: { planId: string; deliveryDate: string }) =>
      api.post(`/consignment/plans/${data.planId}/broadcast`, {
        deliveryDate: data.deliveryDate,
      }),
    onSuccess: () => {
      setShowBroadcastSuccess(true);
      queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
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
      setShowVendorSelection(false);
      setShowDispatchStatus(true);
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

  const products = productsData?.data || [];
  const plants = plantsData?.data || [];
  const distributors = distributorsData?.data || [];
  const vendors = vendorsData || [];

  // Derived values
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

  const handleCalculate = () => {
    if (selectedItems.length === 0 || !plantId || !distributorId) return;
    calculateMutation.mutate({
      items: selectedItems,
      plantId,
      distributorId,
      category: orderCategory,
    });
  };

  const handleSave = () => {
    if (selectedRecIndex === null) return;
    savePlanMutation.mutate({
      plantId,
      distributorId,
      category: orderCategory,
      items: selectedItems,
      selectedRecommendationIndex: selectedRecIndex,
    });
  };

  const handleConfirm = () => {
    if (!savedPlanId) return;
    confirmMutation.mutate(savedPlanId);
  };

  const formatIdr = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount);

  const getSlots = () => {
    if (!recommendations || selectedRecIndex === null) return [];
    const rec = recommendations.recommendations[selectedRecIndex];
    const result: Array<{ slotIndex: number; vehicleTypeName: string; vehicleTypeCode: string }> = [];
    let idx = 0;
    for (const v of rec.vehicles) {
      for (let i = 0; i < v.quantity; i++) {
        result.push({ slotIndex: idx, vehicleTypeName: v.vehicleTypeName, vehicleTypeCode: v.vehicleTypeCode });
        idx++;
      }
    }
    return result;
  };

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

  const initVendorPriorities = () => {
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
    setShowVendorSelection(true);
  };

  const handleDispatch = () => {
    if (!savedPlanId) return;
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
  };

  const getTimeRemaining = (expiresAt: string | null) => {
    if (!expiresAt) return '';
    const remaining = new Date(expiresAt).getTime() - Date.now();
    if (remaining <= 0) return 'Expired';
    const minutes = Math.floor(remaining / 60000);
    return `${minutes} min`;
  };

  const categoryOptions = [
    { value: '', label: 'All Categories' },
    { value: 'uht_milk', label: 'UHT Milk' },
    { value: 'condensed_milk', label: 'Condensed Milk' },
    { value: 'powdered_milk', label: 'Powdered Milk' },
    { value: 'growing_up_milk', label: 'Growing Up Milk' },
    { value: 'maternal_milk', label: 'Maternal Milk' },
  ];

  return (
    <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left Panel: Product Selector */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Package className="h-5 w-5" />
            Select Products
          </h2>
          <Select value={selectedCategory} onValueChange={(val) => setSelectedCategory(val === '_all' ? '' : val)}>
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
                      onChange={(e) =>
                        setQuantities((prev) => ({
                          ...prev,
                          [product.id]: Number(e.target.value) || 0,
                        }))
                      }
                      placeholder="0"
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Running Totals */}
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

      {/* Right Panel: Shipment Details + Recommendations */}
      <div className="space-y-4">
        {/* Shipment Details */}
        <Card>
          <CardContent className="pt-4 space-y-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <TruckIcon className="h-5 w-5" />
              Shipment Details
            </h2>
            <div className="grid grid-cols-1 gap-3">
              <div>
                <Label className="text-sm">Plant (Origin)</Label>
                <Select value={plantId} onValueChange={setPlantId}>
                  <SelectTrigger>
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
                <Select value={distributorId} onValueChange={setDistributorId}>
                  <SelectTrigger>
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
                <Select value={orderCategory} onValueChange={setOrderCategory}>
                  <SelectTrigger>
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
            <Button
              onClick={handleCalculate}
              disabled={
                selectedItems.length === 0 || !plantId || !distributorId || calculateMutation.isPending
              }
              className="w-full"
            >
              <Calculator className="mr-2 h-4 w-4" />
              {calculateMutation.isPending ? 'Calculating...' : 'Calculate Vehicle Recommendations'}
            </Button>
          </CardContent>
        </Card>

        {/* Recommendations */}
        {recommendations && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Vehicle Recommendations (Top 3)</h3>
            {recommendations.recommendations.map((rec, index) => (
              <Card
                key={index}
                className={`cursor-pointer transition-all ${
                  selectedRecIndex === index
                    ? 'ring-2 ring-green-500 border-green-500'
                    : 'hover:border-green-300'
                }`}
                onClick={() => setSelectedRecIndex(index)}
              >
                <CardContent className="pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold">
                      {rec.vehicles
                        .map((v) => `${v.quantity}x ${v.vehicleTypeName}`)
                        .join(' + ')}
                    </div>
                    <Badge variant="secondary" className="text-xs">
                      {rec.vehicleCount} vehicle{rec.vehicleCount > 1 ? 's' : ''}
                    </Badge>
                  </div>
                  <div className="text-lg font-bold text-green-700">
                    {formatIdr(rec.totalCostIdr)}
                  </div>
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

            {/* Action Buttons */}
            {selectedRecIndex !== null && (
              <div className="flex gap-2">
                {!savedPlanId ? (
                  <Button
                    onClick={handleSave}
                    disabled={savePlanMutation.isPending}
                    variant="outline"
                    className="flex-1"
                  >
                    {savePlanMutation.isPending ? 'Saving...' : 'Save as Draft'}
                  </Button>
                ) : (
                  <Button
                    onClick={handleConfirm}
                    disabled={confirmMutation.isPending}
                    className="flex-1 bg-green-600 hover:bg-green-700"
                  >
                    {confirmMutation.isPending
                      ? 'Creating Order...'
                      : 'Confirm & Create Delivery Order'}
                  </Button>
                )}
              </div>
            )}

            {/* Vendor Selection UI (after confirm) */}
            {confirmMutation.isSuccess && !showVendorSelection && !showDispatchStatus && !showBroadcastSuccess && (
              <Card className="border-green-200 bg-green-50">
                <CardContent className="pt-4 space-y-3">
                  <div className="text-sm text-green-800 font-medium">
                    Delivery order created successfully!
                  </div>
                  <Button
                    onClick={initVendorPriorities}
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    <Radio className="mr-2 h-4 w-4" />
                    Select Vendors & Dispatch
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Vendor Priority Selection */}
            {showVendorSelection && (
              <Card>
                <CardContent className="pt-4 space-y-4">
                  <h3 className="text-sm font-semibold">Dispatch to Vendors</h3>
                  <p className="text-xs text-muted-foreground">
                    Set vendor priority for each vehicle slot. The order will go to the
                    first vendor; if they don't confirm within 1 hour, it auto-escalates to
                    the next.
                  </p>

                  {getSlots().map((slot) => (
                    <div key={slot.slotIndex} className="border rounded-md p-3 space-y-2">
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
                                <span className="text-xs font-bold text-muted-foreground w-5">
                                  {idx + 1}
                                </span>
                                <span>{vendor.orgName}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">
                                  {vendor.avgDeliveryHours
                                    ? `${vendor.avgDeliveryHours}h avg`
                                    : 'No data'}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  ({vendor.completedTrips} trips)
                                </span>
                                <div className="flex gap-0.5">
                                  <button
                                    onClick={() => handleMoveVendor(slot.slotIndex, idx, 'up')}
                                    disabled={idx === 0}
                                    className="text-xs px-1 py-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                                  >
                                    ▲
                                  </button>
                                  <button
                                    onClick={() => handleMoveVendor(slot.slotIndex, idx, 'down')}
                                    disabled={idx === (vendorPriorities[slot.slotIndex]?.length || 0) - 1}
                                    className="text-xs px-1 py-0.5 rounded hover:bg-gray-200 disabled:opacity-30"
                                  >
                                    ▼
                                  </button>
                                  <button
                                    onClick={() => handleToggleVendor(slot.slotIndex, vendorId)}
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
                      {/* Add vendor dropdown for unselected vendors */}
                      {vendors.filter((v) => !(vendorPriorities[slot.slotIndex] || []).includes(v.orgId)).length > 0 && (
                        <Select
                          value=""
                          onValueChange={(val) => handleToggleVendor(slot.slotIndex, val)}
                        >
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
                    </div>
                  ))}

                  <div>
                    <Label className="text-sm">Delivery Date</Label>
                    <Input
                      type="date"
                      value={dispatchDate}
                      onChange={(e) => setDispatchDate(e.target.value)}
                      className="w-48 mt-1"
                    />
                  </div>

                  <Button
                    onClick={handleDispatch}
                    disabled={
                      dispatchMutation.isPending ||
                      Object.values(vendorPriorities).some((list) => list.length === 0)
                    }
                    className="w-full bg-blue-600 hover:bg-blue-700"
                  >
                    {dispatchMutation.isPending ? 'Dispatching...' : 'Confirm & Start Dispatch'}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Dispatch Status View */}
            {showDispatchStatus && dispatchStatus && (
              <Card>
                <CardContent className="pt-4 space-y-4">
                  <h3 className="text-sm font-semibold">Dispatch Status</h3>
                  {dispatchStatus.slots.map((slot) => {
                    const confirmedEntry = slot.entries.find((e) => e.status === 'confirmed');
                    return (
                      <div key={slot.slotIndex} className="border rounded-md p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">
                            Slot {slot.slotIndex + 1}: {slot.vehicleTypeName}
                          </span>
                          {confirmedEntry && (
                            <Badge className="bg-green-100 text-green-800 text-xs">
                              Confirmed
                            </Badge>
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
                                      onClick={() => {
                                        if (savedPlanId) {
                                          escalateMutation.mutate({
                                            planId: savedPlanId,
                                            slotIndex: slot.slotIndex,
                                          });
                                        }
                                      }}
                                      disabled={escalateMutation.isPending}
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
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            {showBroadcastSuccess && (
              <div className="rounded-md bg-blue-50 border border-blue-200 p-3 text-sm text-blue-800">
                Order broadcast to all vendors! Track status on the Broadcast Orders page.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Page Component
// ---------------------------------------------------------------------------

export function PerencanaanPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Perencanaan</h1>
      <Tabs defaultValue="kapasitas">
        <TabsList>
          <TabsTrigger value="kapasitas">Kapasitas</TabsTrigger>
          <TabsTrigger value="konsinyasi">Konsinyasi</TabsTrigger>
        </TabsList>
        <TabsContent value="kapasitas">
          <KapasitasTab />
        </TabsContent>
        <TabsContent value="konsinyasi">
          <KonsinyasiTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
