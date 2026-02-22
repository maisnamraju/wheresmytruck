import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useNavigate } from '@tanstack/react-router';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Building2, Truck, BarChart3, LogOut } from 'lucide-react';

// Types matching the delivery-status API response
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

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function isCurrentMonth(dateStr: string | null): boolean {
  if (!dateStr) return false;
  const date = new Date(dateStr);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth()
  );
}

export function ProfilePage() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  // Fetch delivery statuses for stats computation
  const { data, isLoading } = useQuery({
    queryKey: ['driver-profile-stats'],
    queryFn: () => api.get<TripListResponse>('/delivery-status?limit=200'),
  });

  const stats = useMemo(() => {
    const items = data?.data ?? [];

    // Filter to current month
    const currentMonthTrips = items.filter((trip) =>
      isCurrentMonth(trip.createdAt),
    );

    // Count trips where all DOs are completed
    const tripsCompleted = currentMonthTrips.filter(
      (trip) => trip.currentStatus === 'completed',
    ).length;

    // Count total DOs with completed status
    // Since the API groups by trip and gives us trip-level status,
    // we count completed DOs from all current-month trips
    let dosDelivered = 0;
    for (const trip of currentMonthTrips) {
      if (trip.currentStatus === 'completed') {
        dosDelivered += trip.deliveryOrders.length;
      }
    }

    // POD count: use the same as DO terkirim for now
    const podSubmitted = dosDelivered;

    return { tripsCompleted, dosDelivered, podSubmitted };
  }, [data]);

  // Get vehicle info from the most recent trip
  const vehicleInfo = useMemo(() => {
    const items = data?.data ?? [];
    if (items.length === 0) return null;
    // First item is the most recent due to desc ordering
    const plate = items[0].vehiclePlate;
    return plate ? { plate } : null;
  }, [data]);

  const handleLogout = () => {
    logout();
    navigate({ to: '/login' });
  };

  const initials = user?.name ? getInitials(user.name) : 'D';

  return (
    <div className="p-4 space-y-5 pb-24">
      {/* Avatar section */}
      <div className="flex flex-col items-center space-y-2 pt-4">
        <Avatar className="w-20 h-20">
          <AvatarFallback className="bg-green-600 text-white text-2xl font-bold">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="text-center space-y-0.5">
          <h1 className="text-xl font-bold">{user?.name || 'Driver'}</h1>
          <p className="text-sm text-muted-foreground">{user?.email || '-'}</p>
          {user?.phone && (
            <p className="text-sm text-muted-foreground">{user.phone}</p>
          )}
        </div>
      </div>

      <Separator />

      {/* Organization card */}
      <Card>
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            Organisasi
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 pt-0">
          <p className="text-sm">
            {user?.organizationId || 'Tidak ada organisasi'}
          </p>
        </CardContent>
      </Card>

      {/* Vehicle card */}
      {vehicleInfo && (
        <Card>
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Truck className="h-4 w-4 text-muted-foreground" />
              Kendaraan
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0">
            <p className="text-sm font-medium">{vehicleInfo.plate}</p>
          </CardContent>
        </Card>
      )}

      {/* Monthly stats card */}
      <Card>
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
            Statistik Bulan Ini
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 pt-0">
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-5 w-40 bg-muted animate-pulse rounded"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Trip selesai</span>
                <span className="font-medium">{stats.tripsCompleted}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">DO terkirim</span>
                <span className="font-medium">{stats.dosDelivered}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">POD disubmit</span>
                <span className="font-medium">{stats.podSubmitted}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* App info */}
      <p className="text-center text-xs text-muted-foreground">
        WMT Driver v1.0.0
      </p>

      {/* Logout button */}
      <Button
        variant="destructive"
        className="w-full h-12"
        onClick={handleLogout}
      >
        <LogOut className="mr-2 h-4 w-4" />
        Keluar
      </Button>
    </div>
  );
}
