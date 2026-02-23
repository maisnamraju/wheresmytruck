import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api';
import { Truck, MapPin, Navigation, Package, CheckCircle, Search, Phone } from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TripDO {
  deliveryOrderId: string;
  doNumber: string;
  distributorName: string | null;
  currentStatus: string;
  statusUpdatedAt: string | null;
}

interface Trip {
  tripId: string;
  tripCode: string;
  vendorName: string;
  vehiclePlate: string | null;
  driverPhone: string | null;
  deliveryOrders: TripDO[];
  overallStatus: string;
  statusDurationMinutes: number;
}

interface OperasionalResponse {
  stats: {
    activeTrips: number;
    atMdc: number;
    inTransit: number;
    atDestination: number;
    completedToday: number;
  };
  data: Trip[];
  total: number;
  page: number;
  limit: number;
}

interface OrgItem {
  id: string;
  name: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_STEPS = [
  { key: 'entrance_mdc', label: 'Entrance' },
  { key: 'stuffing_start', label: 'Stuff Start' },
  { key: 'stuffing_finish', label: 'Stuff End' },
  { key: 'exit_mdc', label: 'Exit MDC' },
  { key: 'arrival_destination', label: 'Arrival' },
  { key: 'unloading_start', label: 'Unload Start' },
  { key: 'unloading_finish', label: 'Unload End' },
  { key: 'completed', label: 'Done' },
] as const;

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'entrance_mdc', label: 'At MDC' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'at_destination', label: 'At Destination' },
  { value: 'completed', label: 'Completed' },
] as const;

// Time thresholds in minutes for red highlighting
const TIME_THRESHOLDS: Record<string, number> = {
  entrance_mdc: 60,
  stuffing_start: 120,
  stuffing_finish: 120,
  exit_mdc: 30,
  transit: 480,
  arrival_destination: 120,
  unloading_start: 120,
  unloading_finish: 120,
};

const statusBadgeColors: Record<string, string> = {
  pending: 'bg-gray-100 text-gray-800',
  entrance_mdc: 'bg-blue-100 text-blue-800',
  stuffing_start: 'bg-orange-100 text-orange-800',
  stuffing_finish: 'bg-orange-100 text-orange-800',
  exit_mdc: 'bg-indigo-100 text-indigo-800',
  in_transit: 'bg-cyan-100 text-cyan-800',
  arrival_destination: 'bg-purple-100 text-purple-800',
  unloading_start: 'bg-pink-100 text-pink-800',
  unloading_finish: 'bg-pink-100 text-pink-800',
  completed: 'bg-green-100 text-green-800',
};

// ---------------------------------------------------------------------------
// Progress Stepper (simplified dots version)
// ---------------------------------------------------------------------------

function getStepIndex(statusKey: string): number {
  return STATUS_STEPS.findIndex((s) => s.key === statusKey);
}

function MiniProgressStepper({ currentStatus }: { currentStatus: string }) {
  const currentIndex = getStepIndex(currentStatus);

  return (
    <div className="flex items-center gap-1 overflow-x-auto py-1">
      {STATUS_STEPS.map((step, index) => {
        const isActive = index <= currentIndex;
        return (
          <div key={step.key} className="flex items-center">
            <div className="flex flex-col items-center">
              <div
                className={`h-2.5 w-2.5 rounded-full ${
                  isActive ? 'bg-green-500' : 'bg-gray-300'
                }`}
              />
              <span
                className={`text-[9px] mt-0.5 whitespace-nowrap ${
                  isActive ? 'text-green-700 font-medium' : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
            </div>
            {index < STATUS_STEPS.length - 1 && (
              <div
                className={`h-0.5 w-3 mx-0.5 mt-[-10px] ${
                  index < currentIndex ? 'bg-green-500' : 'bg-gray-300'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trip Card
// ---------------------------------------------------------------------------

function TripCard({ trip }: { trip: Trip }) {
  const isOverThreshold =
    TIME_THRESHOLDS[trip.overallStatus] !== undefined &&
    trip.statusDurationMinutes > TIME_THRESHOLDS[trip.overallStatus];

  return (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium">{trip.tripCode}</CardTitle>
          <Badge
            variant="secondary"
            className={statusBadgeColors[trip.overallStatus] || 'bg-gray-100 text-gray-800'}
          >
            {trip.overallStatus.replace(/_/g, ' ')}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground mt-1">
          <span className="flex items-center gap-1">
            <Truck className="h-3.5 w-3.5" />
            {trip.vendorName}
          </span>
          <span>{trip.vehiclePlate || 'No vehicle'}</span>
          {trip.driverPhone && (
            <span className="flex items-center gap-1">
              <Phone className="h-3.5 w-3.5" />
              {trip.driverPhone}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* DOs with progress */}
        {trip.deliveryOrders.map((doItem) => (
          <div key={doItem.deliveryOrderId} className="rounded border p-2 space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">{doItem.doNumber}</span>
              <Badge
                variant="secondary"
                className={
                  statusBadgeColors[doItem.currentStatus] || 'bg-gray-100 text-gray-800'
                }
              >
                {doItem.currentStatus.replace(/_/g, ' ')}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground">
              {doItem.distributorName || '-'}
            </div>
            <MiniProgressStepper currentStatus={doItem.currentStatus} />
          </div>
        ))}
      </CardContent>
      <CardFooter className="pt-0">
        <div className="flex items-center justify-between w-full text-sm">
          <span className="text-muted-foreground">
            Status: {trip.overallStatus.replace(/_/g, ' ')}
          </span>
          <span className={isOverThreshold ? 'text-red-600 font-semibold' : 'text-muted-foreground'}>
            {trip.statusDurationMinutes} min at current status
          </span>
        </div>
      </CardFooter>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export function OperasionalPage() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Build query params
  const queryParams = new URLSearchParams();
  queryParams.set('page', page.toString());
  queryParams.set('limit', '20');
  if (statusFilter) queryParams.set('status', statusFilter);
  if (vendorFilter) queryParams.set('vendorId', vendorFilter);
  if (searchQuery) queryParams.set('search', searchQuery);

  const { data, isLoading } = useQuery({
    queryKey: ['operasional', { page, statusFilter, vendorFilter, searchQuery }],
    queryFn: () =>
      api.get<OperasionalResponse>(`/operasional?${queryParams.toString()}`),
    refetchInterval: 30000,
  });

  // Fetch vendor list for dropdown
  const { data: orgsData } = useQuery({
    queryKey: ['orgs-list'],
    queryFn: () =>
      api.get<{ data: OrgItem[] }>('/organizations?limit=100'),
  });

  const stats = data?.stats || {
    activeTrips: 0,
    atMdc: 0,
    inTransit: 0,
    atDestination: 0,
    completedToday: 0,
  };
  const trips = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));
  const orgs = orgsData?.data || [];

  const statCards = [
    {
      label: 'Active Trips',
      value: stats.activeTrips,
      filterValue: '',
      icon: Truck,
      bgColor: 'bg-blue-100',
      iconColor: 'text-blue-600',
    },
    {
      label: 'At MDC',
      value: stats.atMdc,
      filterValue: 'entrance_mdc',
      icon: MapPin,
      bgColor: 'bg-orange-100',
      iconColor: 'text-orange-600',
    },
    {
      label: 'In Transit',
      value: stats.inTransit,
      filterValue: 'in_transit',
      icon: Navigation,
      bgColor: 'bg-cyan-100',
      iconColor: 'text-cyan-600',
    },
    {
      label: 'At Destination',
      value: stats.atDestination,
      filterValue: 'at_destination',
      icon: Package,
      bgColor: 'bg-purple-100',
      iconColor: 'text-purple-600',
    },
    {
      label: 'Completed Today',
      value: stats.completedToday,
      filterValue: 'completed',
      icon: CheckCircle,
      bgColor: 'bg-green-100',
      iconColor: 'text-green-600',
    },
  ];

  const handleStatClick = (filterValue: string) => {
    setStatusFilter(filterValue);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Operasional</h1>

      {/* Stat cards */}
      <div className="grid grid-cols-5 gap-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          const isActive = statusFilter === stat.filterValue;
          return (
            <Card
              key={stat.label}
              className={`cursor-pointer transition-shadow hover:shadow-md ${
                isActive ? 'ring-2 ring-primary' : ''
              }`}
              onClick={() => handleStatClick(stat.filterValue)}
            >
              <CardContent className="pt-4 flex items-center gap-3">
                <div className={`rounded-full ${stat.bgColor} p-2`}>
                  <Icon className={`h-5 w-5 ${stat.iconColor}`} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="text-2xl font-bold">{stat.value}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Filters row */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Select
            value={statusFilter || 'all'}
            onValueChange={(v) => {
              setStatusFilter(v === 'all' ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <SelectItem key={opt.value || 'all'} value={opt.value || 'all'}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={vendorFilter || 'all'}
            onValueChange={(v) => {
              setVendorFilter(v === 'all' ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue placeholder="All Vendors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Vendors</SelectItem>
              {orgs.map((org) => (
                <SelectItem key={org.id} value={org.id}>
                  {org.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search DO number or trip code..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="pl-10"
          />
        </div>
      </div>

      {/* Trip card list */}
      {isLoading ? (
        <div className="text-center py-8 text-muted-foreground">Loading...</div>
      ) : trips.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">No trips found</div>
      ) : (
        trips.map((trip) => <TripCard key={trip.tripId} trip={trip} />)
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * 20 + 1} to {Math.min(page * 20, total)} of {total} results
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(page - 1)}
              disabled={page === 1}
            >
              Previous
            </Button>
            <span className="text-sm">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(page + 1)}
              disabled={page === totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
