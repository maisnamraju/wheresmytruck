import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  ClipboardList,
  XCircle,
  Clock,
  CheckCircle,
  MapPin,
  Flag,
  Search,
  Download,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface DashboardStats {
  orderStatus: {
    total: number;
    cancelled: number;
    unconfirmed: number;
    confirmed: number;
    notConfirmed: number;
    notArrived: number;
    arrived: number;
  };
  monthly: {
    totalOrders: number;
    cancelled: number;
  };
  performance: {
    confirmationRate: number;
    arrivalRate: number;
    truckUtilization: number;
    deliveryRate: number;
  };
}

interface TrackingRow {
  allocationId: string;
  allocationDate: string | null;
  allocationStatus: string | null;
  doId: string | null;
  doNumber: string | null;
  category: string | null;
  shipToParty: string | null;
  incoterms: string | null;
  volumeCbm: string | null;
  weightKg: string | null;
  plantName: string | null;
  plantCode: string | null;
  distributorName: string | null;
  distributorCity: string | null;
  vehiclePlate: string | null;
  pickupDate: string | null;
  pickupTime: string | null;
  closingDate: string | null;
  etdVessel: string | null;
  currentStatus: string | null;
  tripCode: string | null;
  transporterName: string | null;
}

interface PaginatedResponse {
  data: TrackingRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const STATUS_COLORS: Record<string, string> = {
  planned: 'bg-blue-100 text-blue-800',
  entrance_mdc: 'bg-yellow-100 text-yellow-800',
  stuffing_start: 'bg-orange-100 text-orange-800',
  stuffing_finish: 'bg-orange-100 text-orange-800',
  exit_mdc: 'bg-purple-100 text-purple-800',
  arrival_destination: 'bg-green-100 text-green-800',
  unloading_start: 'bg-green-100 text-green-800',
  unloading_finish: 'bg-green-100 text-green-800',
  completed: 'bg-emerald-100 text-emerald-800',
};

const STATUS_LABELS: Record<string, string> = {
  planned: 'Planned',
  entrance_mdc: 'Entrance MDC',
  stuffing_start: 'Stuffing Start',
  stuffing_finish: 'Stuffing Finish',
  exit_mdc: 'Exit MDC',
  arrival_destination: 'Arrived',
  unloading_start: 'Unloading',
  unloading_finish: 'Unloading Done',
  completed: 'Completed',
};

function ProgressBar({ value, label, count }: { value: number; label: string; count: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-40 text-sm text-muted-foreground truncate">{label}</span>
      <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-green-500 rounded-full transition-all"
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
      <span className="w-12 text-sm font-medium text-right">{count}</span>
      <span className="w-12 text-sm text-muted-foreground text-right">{value}%</span>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuthStore();
  const today = new Date().toISOString().split('T')[0];
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0];

  const [dateFrom, setDateFrom] = useState(weekAgo);
  const [dateTo, setDateTo] = useState(today);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');

  // Dashboard stats
  const { data: stats, isLoading: statsLoading } = useQuery<DashboardStats>({
    queryKey: ['dashboard', 'stats', dateFrom, dateTo],
    queryFn: () =>
      api.get<DashboardStats>(
        `/dashboard/stats?dateFrom=${dateFrom}&dateTo=${dateTo}`,
      ),
  });

  // Tracking table
  const { data: tracking, isLoading: trackingLoading } = useQuery<PaginatedResponse>({
    queryKey: ['tracking', dateFrom, dateTo, search, page, statusFilter],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      return api.get<PaginatedResponse>(`/tracking?${params.toString()}`);
    },
  });

  const handleExportCsv = () => {
    const params = new URLSearchParams();
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    window.open(api.getDownloadUrl(`/tracking/export/csv?${params.toString()}`), '_blank');
  };

  const os = stats?.orderStatus;
  const perf = stats?.performance;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Date:</span>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-36"
          />
          <span className="text-sm">-</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-36"
          />
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <Card>
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-blue-600" />
              <div>
                <p className="text-2xl font-bold">{os?.total ?? '--'}</p>
                <p className="text-xs text-muted-foreground">Total Pesanan</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-600" />
              <div>
                <p className="text-2xl font-bold">{os?.cancelled ?? '--'}</p>
                <p className="text-xs text-muted-foreground">Batal</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-yellow-600" />
              <div>
                <p className="text-2xl font-bold">{os?.unconfirmed ?? '--'}</p>
                <p className="text-xs text-muted-foreground">Belum Konfirmasi</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              <div>
                <p className="text-2xl font-bold">{os?.confirmed ?? '--'}</p>
                <p className="text-xs text-muted-foreground">Sudah Konfirmasi</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-orange-600" />
              <div>
                <p className="text-2xl font-bold">{os?.notArrived ?? '--'}</p>
                <p className="text-xs text-muted-foreground">Belum Datang</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2">
              <Flag className="h-5 w-5 text-emerald-600" />
              <div>
                <p className="text-2xl font-bold">{os?.arrived ?? '--'}</p>
                <p className="text-xs text-muted-foreground">Sudah Datang</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Performance Bars */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Performa</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {statsLoading ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : (
            <>
              <ProgressBar
                label="Total Konfirmasi"
                count={os?.confirmed ?? 0}
                value={perf?.confirmationRate ?? 0}
              />
              <ProgressBar
                label="Total Kedatangan"
                count={os?.arrived ?? 0}
                value={perf?.arrivalRate ?? 0}
              />
              <ProgressBar
                label="Penggunaan Truk"
                count={0}
                value={perf?.truckUtilization ?? 0}
              />
              <ProgressBar
                label="Total Pengiriman"
                count={os?.arrived ?? 0}
                value={perf?.deliveryRate ?? 0}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Tracking Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Realtime Tracking Order</CardTitle>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search DO, plate, trip..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-64 pl-9"
                />
              </div>
              <select
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Status</option>
                <option value="planned">Planned</option>
                <option value="entrance_mdc">Entrance MDC</option>
                <option value="stuffing_start">Stuffing</option>
                <option value="exit_mdc">Exit MDC</option>
                <option value="arrival_destination">Arrived</option>
                <option value="completed">Completed</option>
              </select>
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="h-4 w-4 mr-1" />
                CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="pb-2 pr-3 font-medium">#</th>
                  <th className="pb-2 pr-3 font-medium">DO Number</th>
                  <th className="pb-2 pr-3 font-medium">Ship-to Party</th>
                  <th className="pb-2 pr-3 font-medium">Incoterms</th>
                  <th className="pb-2 pr-3 font-medium">Plant</th>
                  <th className="pb-2 pr-3 font-medium">Distributor</th>
                  <th className="pb-2 pr-3 font-medium">Volume</th>
                  <th className="pb-2 pr-3 font-medium">Vehicle</th>
                  <th className="pb-2 pr-3 font-medium">Pickup</th>
                  <th className="pb-2 pr-3 font-medium">Trip</th>
                  <th className="pb-2 pr-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {trackingLoading ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto" />
                    </td>
                  </tr>
                ) : tracking?.data.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-muted-foreground">
                      No tracking data found
                    </td>
                  </tr>
                ) : (
                  tracking?.data.map((row, idx) => (
                    <tr key={row.allocationId} className="border-b hover:bg-gray-50">
                      <td className="py-2 pr-3">{(page - 1) * 20 + idx + 1}</td>
                      <td className="py-2 pr-3 font-medium">{row.doNumber}</td>
                      <td className="py-2 pr-3 max-w-[150px] truncate">{row.shipToParty}</td>
                      <td className="py-2 pr-3">{row.incoterms}</td>
                      <td className="py-2 pr-3">{row.plantCode}</td>
                      <td className="py-2 pr-3 max-w-[150px] truncate">{row.distributorName}</td>
                      <td className="py-2 pr-3">{row.volumeCbm}</td>
                      <td className="py-2 pr-3">{row.vehiclePlate || '-'}</td>
                      <td className="py-2 pr-3">
                        {row.pickupDate ? `${row.pickupDate} ${row.pickupTime || ''}` : '-'}
                      </td>
                      <td className="py-2 pr-3">{row.tripCode || '-'}</td>
                      <td className="py-2 pr-3">
                        {row.currentStatus ? (
                          <Badge
                            variant="secondary"
                            className={STATUS_COLORS[row.currentStatus] || 'bg-gray-100'}
                          >
                            {STATUS_LABELS[row.currentStatus] || row.currentStatus}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-gray-100">
                            {row.allocationStatus === 'pending' ? 'Pending' : row.allocationStatus || '-'}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {tracking && tracking.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <span className="text-sm text-muted-foreground">
                Page {tracking.page} of {tracking.totalPages} ({tracking.total} results)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= tracking.totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
