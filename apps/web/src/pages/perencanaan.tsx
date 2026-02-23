import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { ClipboardList, CheckSquare, AlertTriangle, Truck } from 'lucide-react';
import { KonsinyasiWizard } from '@/components/konsinyasi/konsinyasi-wizard';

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
  return <KonsinyasiWizard />;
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
