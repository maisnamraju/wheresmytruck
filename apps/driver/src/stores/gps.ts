import { create } from 'zustand';
import { api } from '@/lib/api';

interface GpsPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  speed: number | null;
  heading: number | null;
}

interface GpsState {
  isTracking: boolean;
  watchId: number | null;
  lastPosition: GpsPosition | null;
  lastSentAt: Date | null;
  broadcastCount: number;
  startTime: Date | null;
  activeTripId: string | null;
  error: string | null;
  startTracking: (tripId: string) => void;
  stopTracking: () => void;
}

// Module-level variable for the broadcast interval (not serializable, so kept outside store)
let broadcastIntervalId: ReturnType<typeof setInterval> | null = null;

const STORAGE_KEY_TRACKING = 'driver_gps_tracking';
const STORAGE_KEY_TRIP_ID = 'driver_gps_tripId';
const BROADCAST_INTERVAL_MS = 30_000;

function clearBroadcastInterval() {
  if (broadcastIntervalId !== null) {
    clearInterval(broadcastIntervalId);
    broadcastIntervalId = null;
  }
}

export const useGpsStore = create<GpsState>((set, get) => ({
  isTracking: false,
  watchId: null,
  lastPosition: null,
  lastSentAt: null,
  broadcastCount: 0,
  startTime: null,
  activeTripId: null,
  error: null,

  startTracking: (tripId: string) => {
    // If already tracking, stop first
    const current = get();
    if (current.isTracking) {
      get().stopTracking();
    }

    // Set initial state
    set({
      isTracking: true,
      activeTripId: tripId,
      startTime: new Date(),
      broadcastCount: 0,
      error: null,
      lastPosition: null,
      lastSentAt: null,
    });

    // Persist to localStorage
    localStorage.setItem(STORAGE_KEY_TRACKING, 'true');
    localStorage.setItem(STORAGE_KEY_TRIP_ID, tripId);

    // Start watching position
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        set({
          lastPosition: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            speed: position.coords.speed,
            heading: position.coords.heading,
          },
          error: null,
        });
      },
      (err) => {
        let errorMsg = 'Gagal mendapatkan lokasi';
        switch (err.code) {
          case err.PERMISSION_DENIED:
            errorMsg = 'Izin lokasi ditolak. Aktifkan GPS di pengaturan.';
            break;
          case err.POSITION_UNAVAILABLE:
            errorMsg = 'Lokasi tidak tersedia.';
            break;
          case err.TIMEOUT:
            errorMsg = 'Permintaan lokasi timeout.';
            break;
        }
        set({ error: errorMsg });
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 5000,
      }
    );

    set({ watchId });

    // Set up broadcast interval
    clearBroadcastInterval();
    broadcastIntervalId = setInterval(async () => {
      const state = get();
      if (!state.lastPosition || !state.activeTripId) return;

      try {
        await api.post('/gps/location', {
          tripId: state.activeTripId,
          latitude: state.lastPosition.latitude,
          longitude: state.lastPosition.longitude,
          accuracy: state.lastPosition.accuracy,
          speed: state.lastPosition.speed,
          heading: state.lastPosition.heading,
          timestamp: new Date().toISOString(),
        });

        set((s) => ({
          lastSentAt: new Date(),
          broadcastCount: s.broadcastCount + 1,
          error: null,
        }));
      } catch (err) {
        // Set error but keep tracking
        set({
          error:
            err instanceof Error
              ? `Gagal mengirim lokasi: ${err.message}`
              : 'Gagal mengirim lokasi',
        });
      }
    }, BROADCAST_INTERVAL_MS);
  },

  stopTracking: () => {
    const state = get();

    // Clear geolocation watch
    if (state.watchId !== null) {
      navigator.geolocation.clearWatch(state.watchId);
    }

    // Clear broadcast interval
    clearBroadcastInterval();

    // Remove from localStorage
    localStorage.removeItem(STORAGE_KEY_TRACKING);
    localStorage.removeItem(STORAGE_KEY_TRIP_ID);

    // Reset state
    set({
      isTracking: false,
      watchId: null,
      lastPosition: null,
      lastSentAt: null,
      broadcastCount: 0,
      startTime: null,
      activeTripId: null,
      error: null,
    });
  },
}));

// Auto-restart tracking if it was active before page reload
function autoRestart() {
  try {
    const wasTracking = localStorage.getItem(STORAGE_KEY_TRACKING) === 'true';
    const savedTripId = localStorage.getItem(STORAGE_KEY_TRIP_ID);
    if (wasTracking && savedTripId) {
      useGpsStore.getState().startTracking(savedTripId);
    }
  } catch {
    // localStorage not available or corrupted — ignore
  }
}

autoRestart();
