import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Truck, Package, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { relativeTime } from '@/lib/utils';
import {
  STATUS_LABELS,
  STATUS_ORDER,
  getStatusBadgeClasses,
} from '@/lib/constants';
import { Card, CardContent } from '@/components/ui/card';

// Types matching API response shape
interface DeliveryOrderSummary {
  doId: string;
  doNumber: string;
  category: string | null;
  distributorName: string | null;
}

interface TripItem {
  tripId: string;
  tripCode: string;
  category: string | null;
  currentStatus: string;
  vehiclePlate: string | null;
  driverPhone: string | null;
  distributorName: string | null;
  deliveryOrders: DeliveryOrderSummary[];
  documents: { ktp: boolean; sim: boolean; stnk: boolean; kir: boolean } | null;
  truckPhotoKey: string | null;
  volume: number | null;
  createdAt: string | null;
}

interface TripListResponse {
  data: TripItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: {
    entrance_mdc: number;
    stuffing: number;
    exit_mdc: number;
  };
}

type TabKey = 'active' | 'upcoming' | 'done';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'done', label: 'Done' },
];

function classifyTrip(status: string): TabKey {
  if (status === 'planned') return 'upcoming';
  if (status === 'completed') return 'done';
  // entrance_mdc through unloading_finish
  return 'active';
}

function SkeletonCard() {
  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-4 w-28 bg-muted animate-pulse rounded" />
          <div className="h-5 w-20 bg-muted animate-pulse rounded-full" />
        </div>
        <div className="h-3 w-48 bg-muted animate-pulse rounded" />
        <div className="h-3 w-24 bg-muted animate-pulse rounded" />
      </CardContent>
    </Card>
  );
}

function EmptyState({ tab }: { tab: TabKey }) {
  const labels: Record<TabKey, string> = {
    active: 'active',
    upcoming: 'mendatang',
    done: 'selesai',
  };
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Truck className="h-16 w-16 text-muted-foreground/40 mb-4" />
      <p className="text-muted-foreground">
        Tidak ada trip {labels[tab]}
      </p>
    </div>
  );
}

function TripCard({ trip }: { trip: TripItem }) {
  const firstDO = trip.deliveryOrders[0];
  const distributorName = firstDO?.distributorName || trip.distributorName || '-';

  return (
    <Link
      to="/trips/$tripId"
      params={{ tripId: trip.tripId }}
      className="block"
    >
      <Card className="active:bg-accent/50 transition-colors">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="font-semibold text-sm">{trip.tripCode}</span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(trip.currentStatus)}`}
            >
              {STATUS_LABELS[trip.currentStatus] || trip.currentStatus}
            </span>
          </div>

          <div className="flex items-center gap-1 text-sm text-muted-foreground mb-1">
            <Package className="h-3.5 w-3.5 flex-shrink-0" />
            <span>
              {trip.deliveryOrders.length} DO &middot; {distributorName}
            </span>
          </div>

          <div className="flex items-center justify-between">
            {trip.createdAt && (
              <span className="text-xs text-muted-foreground">
                {relativeTime(trip.createdAt)}
              </span>
            )}
            <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export function TripListPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('active');

  const { data, isLoading } = useQuery({
    queryKey: ['driver-trips'],
    queryFn: () => api.get<TripListResponse>('/delivery-status?limit=100'),
  });

  const trips = data?.data ?? [];

  const filteredTrips = trips.filter(
    (trip) => classifyTrip(trip.currentStatus) === activeTab,
  );

  return (
    <div className="flex flex-col h-full">
      {/* Tab filter bar */}
      <div className="sticky top-0 z-10 bg-background border-b">
        <div className="flex">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 py-3 min-h-[48px] text-sm font-medium text-center transition-colors relative ${
                activeTab === tab.key
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
              {activeTab === tab.key && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Trip cards list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {isLoading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : filteredTrips.length === 0 ? (
          <EmptyState tab={activeTab} />
        ) : (
          filteredTrips.map((trip) => (
            <TripCard key={trip.tripId} trip={trip} />
          ))
        )}
      </div>
    </div>
  );
}
