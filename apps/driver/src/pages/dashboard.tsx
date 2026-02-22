import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Truck, ArrowRight } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { useGpsStore } from '@/stores/gps';
import {
  STATUS_LABELS,
  STATUS_ORDER,
  getStatusBadgeClasses,
  getNextStatus,
} from '@/lib/constants';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

// Types
interface DeliveryStatusItem {
  tripId: string;
  tripCode: string;
  deliveryOrderId: string;
  doNumber: string;
  currentStatus: string;
  plantName: string;
  distributorName: string;
  distributorCity: string;
  vehiclePlate: string;
  driverPhone: string;
}

interface DeliveryStatusResponse {
  data: DeliveryStatusItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface TripSummary {
  tripId: string;
  tripCode: string;
  doCount: number;
  plantName: string;
  distributorName: string;
  distributorCity: string;
  vehiclePlate: string;
  furthestStatus: string;
  classification: 'active' | 'pending' | 'done';
}

// Helpers

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

function classifyStatus(status: string): 'active' | 'pending' | 'done' {
  if (status === 'planned') return 'pending';
  if (status === 'completed') return 'done';
  // entrance_mdc through unloading_finish
  return 'active';
}

function getFurthestStatus(statuses: string[]): string {
  let maxIdx = -1;
  let maxStatus = 'planned';
  for (const s of statuses) {
    const idx = STATUS_ORDER.indexOf(s);
    if (idx > maxIdx) {
      maxIdx = idx;
      maxStatus = s;
    }
  }
  return maxStatus;
}

function groupTrips(items: DeliveryStatusItem[]): TripSummary[] {
  const groups = new Map<string, DeliveryStatusItem[]>();
  for (const item of items) {
    const existing = groups.get(item.tripId);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(item.tripId, [item]);
    }
  }

  const trips: TripSummary[] = [];
  for (const [tripId, dos] of groups) {
    const first = dos[0];
    const statuses = dos.map((d) => d.currentStatus);
    const furthestStatus = getFurthestStatus(statuses);

    trips.push({
      tripId,
      tripCode: first.tripCode,
      doCount: dos.length,
      plantName: first.plantName,
      distributorName: first.distributorName,
      distributorCity: first.distributorCity,
      vehiclePlate: first.vehiclePlate,
      furthestStatus,
      classification: classifyStatus(furthestStatus),
    });
  }

  return trips;
}

// Components

function SkeletonDashboard() {
  return (
    <div className="p-4 space-y-4">
      {/* Greeting skeleton */}
      <div className="space-y-2">
        <div className="h-6 w-48 bg-muted animate-pulse rounded" />
        <div className="h-4 w-32 bg-muted animate-pulse rounded" />
      </div>

      {/* Stat cards skeleton */}
      <div className="flex gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex-1 h-20 bg-muted animate-pulse rounded-lg" />
        ))}
      </div>

      {/* GPS skeleton */}
      <div className="h-10 bg-muted animate-pulse rounded-lg" />

      {/* Trip card skeleton */}
      <div className="h-40 bg-muted animate-pulse rounded-lg" />
    </div>
  );
}

function StatCard({
  value,
  label,
  borderColor,
}: {
  value: number;
  label: string;
  borderColor: string;
}) {
  return (
    <Card className={`flex-1 border-l-4 ${borderColor}`}>
      <CardContent className="p-3">
        <div className="text-2xl font-bold">{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  );
}

function GpsIndicator() {
  const { isTracking, lastSentAt } = useGpsStore();

  const formatLastSent = (date: Date | null): string => {
    if (!date) return '-';
    const diffMs = Date.now() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 5) return 'Baru saja';
    if (diffSec < 60) return `${diffSec}s lalu`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m lalu`;
    const diffHour = Math.floor(diffMin / 60);
    return `${diffHour}j lalu`;
  };

  return (
    <div className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 min-h-[48px]">
      <div className="flex items-center gap-2">
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            isTracking ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
          }`}
        />
        <span className="text-sm font-medium">
          GPS Tracking: {isTracking ? 'ON' : 'OFF'}
        </span>
      </div>
      <span className="text-xs text-muted-foreground">
        Last sent: {formatLastSent(lastSentAt)}
      </span>
    </div>
  );
}

function TripCard({
  trip,
  variant,
}: {
  trip: TripSummary;
  variant: 'active' | 'next';
}) {
  const isActive = variant === 'active';
  const nextStatus = getNextStatus(trip.furthestStatus);

  return (
    <Card className={isActive ? 'shadow-md' : 'opacity-80'}>
      <CardContent className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-sm">{trip.tripCode}</span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(trip.furthestStatus)}`}
          >
            {STATUS_LABELS[trip.furthestStatus] || trip.furthestStatus}
          </span>
        </div>

        <div className="text-sm text-muted-foreground">
          {trip.doCount} DO &middot; {trip.plantName} &rarr; {trip.distributorName}
          {trip.distributorCity ? `, ${trip.distributorCity}` : ''}
        </div>

        {nextStatus && (
          <div className="text-xs text-muted-foreground">
            Next: {STATUS_LABELS[nextStatus] || nextStatus}
          </div>
        )}

        {isActive && (
          <Link to="/trips/$tripId" params={{ tripId: trip.tripId }}>
            <Button size="sm" className="w-full mt-1">
              Update Status <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Truck className="h-16 w-16 text-muted-foreground/40 mb-4" />
      <p className="text-muted-foreground">Belum ada trip yang ditugaskan</p>
    </div>
  );
}

// Main page

export function DashboardPage() {
  const { user } = useAuthStore();

  const { data, isLoading } = useQuery({
    queryKey: ['driver-dashboard'],
    queryFn: () => api.get<DeliveryStatusResponse>('/delivery-status?limit=100'),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return <SkeletonDashboard />;
  }

  const items = data?.data ?? [];
  const trips = groupTrips(items);

  const activeTrips = trips.filter((t) => t.classification === 'active');
  const pendingTrips = trips.filter((t) => t.classification === 'pending');
  const doneTrips = trips.filter((t) => t.classification === 'done');

  const activeTrip = activeTrips[0] ?? null;
  const nextTrip = pendingTrips[0] ?? null;
  const hasTrips = trips.length > 0;

  // Get vehicle info from any trip if available
  const vehiclePlate = trips.length > 0 ? trips[0].vehiclePlate : null;

  return (
    <div className="p-4 space-y-4">
      {/* 1. Greeting header */}
      <div>
        <h1 className="text-lg font-bold">
          {getGreeting()}, {user?.name || 'Driver'}
        </h1>
        {vehiclePlate && (
          <p className="text-sm text-muted-foreground">{vehiclePlate}</p>
        )}
      </div>

      {/* 2. Stat cards row */}
      <div className="flex gap-3">
        <StatCard
          value={activeTrips.length}
          label="Active Trips"
          borderColor="border-l-yellow-500"
        />
        <StatCard
          value={pendingTrips.length}
          label="Pending"
          borderColor="border-l-blue-500"
        />
        <StatCard
          value={doneTrips.length}
          label="Done"
          borderColor="border-l-green-500"
        />
      </div>

      {/* 3. GPS tracking indicator */}
      <GpsIndicator />

      {/* 4. Active Trip card */}
      {activeTrip && (
        <div>
          <h2 className="text-sm font-semibold mb-2">Trip Aktif</h2>
          <TripCard trip={activeTrip} variant="active" />
        </div>
      )}

      {/* 5. Next Up card */}
      {nextTrip && (
        <div>
          <h2 className="text-sm font-semibold mb-2">Selanjutnya</h2>
          <TripCard trip={nextTrip} variant="next" />
        </div>
      )}

      {/* 6. Empty state */}
      {!hasTrips && <EmptyState />}
    </div>
  );
}
