import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin, MapPinOff, Radio, AlertTriangle } from 'lucide-react';
import { useGpsStore } from '@/stores/gps';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// Types matching API response shape (same as trips page)
interface TripItem {
  tripId: string;
  tripCode: string;
  currentStatus: string;
}

interface TripListResponse {
  data: TripItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function isActiveTripStatus(status: string): boolean {
  return status !== 'planned' && status !== 'completed';
}

function formatUptime(startTime: Date | null): string {
  if (!startTime) return '0j 0m';
  const diffMs = Date.now() - startTime.getTime();
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}j ${minutes}m`;
}

function formatRelativeTime(date: Date | null): string {
  if (!date) return '-';
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 5) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} detik lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  return `${diffHour} jam lalu`;
}

export function TrackPage() {
  const {
    isTracking,
    lastPosition,
    lastSentAt,
    broadcastCount,
    startTime,
    activeTripId,
    error,
    startTracking,
    stopTracking,
  } = useGpsStore();

  const [selectedTripId, setSelectedTripId] = useState<string>('');
  // Force re-render every second for uptime and relative time displays
  const [, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch active trips
  const { data: tripsData, isLoading: tripsLoading } = useQuery({
    queryKey: ['driver-trips'],
    queryFn: () => api.get<TripListResponse>('/delivery-status?limit=100'),
  });

  const activeTrips = useMemo(() => {
    if (!tripsData?.data) return [];
    return tripsData.data.filter((t) => isActiveTripStatus(t.currentStatus));
  }, [tripsData]);

  // Get current trip code for display
  const activeTripCode = useMemo(() => {
    if (!activeTripId || !tripsData?.data) return activeTripId;
    const trip = tripsData.data.find((t) => t.tripId === activeTripId);
    return trip?.tripCode || activeTripId;
  }, [activeTripId, tripsData]);

  // Auto-select the only trip if there is exactly one
  useEffect(() => {
    if (activeTrips.length === 1 && !selectedTripId) {
      setSelectedTripId(activeTrips[0].tripId);
    }
  }, [activeTrips, selectedTripId]);

  const handleStart = () => {
    if (selectedTripId) {
      startTracking(selectedTripId);
    }
  };

  const handleStop = () => {
    stopTracking();
    setSelectedTripId('');
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Error banner */}
        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-red-700 text-sm">
            <AlertTriangle className="h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Large toggle area */}
        <div className="flex flex-col items-center justify-center py-8">
          <button
            onClick={isTracking ? handleStop : handleStart}
            disabled={!isTracking && (!selectedTripId || activeTrips.length === 0)}
            className="focus:outline-none disabled:opacity-50"
            aria-label={isTracking ? 'Hentikan pelacakan' : 'Mulai pelacakan'}
          >
            <div
              className={`w-32 h-32 rounded-full flex items-center justify-center transition-colors ${
                isTracking
                  ? 'bg-green-500 animate-pulse'
                  : 'bg-gray-300'
              }`}
            >
              {isTracking ? (
                <MapPin className="h-16 w-16 text-white" />
              ) : (
                <MapPinOff className="h-16 w-16 text-gray-500" />
              )}
            </div>
          </button>
          <p className="mt-4 text-lg font-semibold text-center">
            {isTracking ? 'Sedang Melacak' : 'Pelacakan Mati'}
          </p>
          {isTracking && (
            <div className="flex items-center gap-1 mt-1 text-sm text-green-600">
              <Radio className="h-3.5 w-3.5" />
              <span>Live</span>
            </div>
          )}
        </div>

        {/* Current position (when tracking) */}
        {isTracking && lastPosition && (
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardTitle className="text-base">Posisi Saat Ini</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Lat</span>
                  <span className="font-mono">
                    {lastPosition.latitude.toFixed(6)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Lng</span>
                  <span className="font-mono">
                    {lastPosition.longitude.toFixed(6)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Akurasi</span>
                  <span>{Math.round(lastPosition.accuracy)}m</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Terakhir dikirim</span>
                  <span>{formatRelativeTime(lastSentAt)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Active trip info */}
        {isTracking && activeTripId && (
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-500" />
                <span className="text-sm font-medium">
                  Trip Aktif: {activeTripCode}
                </span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Today's stats */}
        <Card>
          <CardHeader className="pb-2 p-4">
            <CardTitle className="text-base">Statistik Hari Ini</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Siaran terkirim</p>
                <p className="text-2xl font-bold">{broadcastCount}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Waktu aktif</p>
                <p className="text-2xl font-bold">
                  {formatUptime(startTime)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Trip selector (when not tracking) */}
        {!isTracking && (
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardTitle className="text-base">Pilih Trip</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              {tripsLoading ? (
                <div className="h-10 w-full bg-muted animate-pulse rounded-md" />
              ) : activeTrips.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Tidak ada trip aktif
                </p>
              ) : activeTrips.length === 1 ? (
                <div className="flex items-center gap-2 rounded-md border p-3">
                  <div className="h-2 w-2 rounded-full bg-blue-500" />
                  <span className="text-sm font-medium">
                    {activeTrips[0].tripCode}
                  </span>
                </div>
              ) : (
                <Select
                  value={selectedTripId}
                  onValueChange={setSelectedTripId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih trip untuk dilacak" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeTrips.map((trip) => (
                      <SelectItem key={trip.tripId} value={trip.tripId}>
                        {trip.tripCode}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Start/Stop button (full width at bottom) */}
      <div className="p-4 border-t bg-background">
        {isTracking ? (
          <Button
            variant="outline"
            className="w-full h-12 text-red-600 border-red-300 hover:bg-red-50 hover:text-red-700"
            onClick={handleStop}
          >
            Hentikan Pelacakan
          </Button>
        ) : (
          <Button
            className="w-full h-12 bg-green-600 hover:bg-green-700"
            disabled={
              tripsLoading ||
              activeTrips.length === 0 ||
              !selectedTripId
            }
            onClick={handleStart}
          >
            {tripsLoading
              ? 'Memuat...'
              : activeTrips.length === 0
                ? 'Tidak ada trip aktif'
                : 'Mulai Pelacakan'}
          </Button>
        )}
      </div>
    </div>
  );
}
