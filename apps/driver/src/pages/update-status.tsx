import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import {
  ChevronLeft,
  Camera,
  MapPin,
  Clock,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { useCamera } from '@/hooks/use-camera';
import {
  STATUS_LABELS,
  STATUS_ORDER,
  getStatusBadgeClasses,
  getNextStatus,
} from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';

// Types matching GET /delivery-status/:tripId response
interface DeliveryStatusDetail {
  id: string;
  tripId: string;
  deliveryOrderId: string;
  currentStatus: string;
  entranceMdcAt: string | null;
  vehiclePlateVerified: string | null;
  driverPhone: string | null;
  hasKtp: boolean | null;
  hasSim: boolean | null;
  hasStnk: boolean | null;
  hasKir: boolean | null;
  truckPhotoKey: string | null;
  stuffingStartAt: string | null;
  stuffingFinishAt: string | null;
  exitMdcAt: string | null;
  exitVolume: string | null;
  exitVehicleNo: string | null;
  exitDriverPhone: string | null;
  arrivalAt: string | null;
  unloadingStartAt: string | null;
  unloadingFinishAt: string | null;
  completedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  doNumber: string | null;
  category: string | null;
  volumeCbm: string | null;
  weightKg: string | null;
  shipToParty: string | null;
  distributorName: string | null;
  distributorCode: string | null;
  distributorCity: string | null;
  plantName: string | null;
  plantCode: string | null;
}

interface TripDetailResponse {
  tripId: string;
  tripCode: string;
  statuses: DeliveryStatusDetail[];
}

// Entrance MDC form data
interface EntranceMdcFormData {
  vehiclePlate: string;
  driverPhone: string;
  hasKtp: boolean;
  hasSim: boolean;
  hasStnk: boolean;
  hasKir: boolean;
}

// Exit MDC form data
interface ExitMdcFormData {
  exitVolume: string;
  exitVehicleNo: string;
  exitDriverPhone: string;
}

/**
 * Find the first DO that is NOT completed and determine what the next status should be.
 * Returns { currentStatus, nextStatus, affectedStatuses } or null if all completed.
 */
function findNextTransition(statuses: DeliveryStatusDetail[]) {
  // Find the earliest (least progressed) status across all DOs
  let earliestIdx = STATUS_ORDER.length;
  for (const s of statuses) {
    const idx = STATUS_ORDER.indexOf(s.currentStatus);
    if (idx !== -1 && idx < earliestIdx) {
      earliestIdx = idx;
    }
  }

  if (earliestIdx >= STATUS_ORDER.length - 1) return null; // all completed

  const currentStatus = STATUS_ORDER[earliestIdx];
  const nextStatus = getNextStatus(currentStatus);
  if (!nextStatus) return null;

  // Get all DOs that are at the current status (these will be transitioned)
  const affectedStatuses = statuses.filter(
    (s) => s.currentStatus === currentStatus
  );

  return { currentStatus, nextStatus, affectedStatuses };
}

function formatTimestamp(date: Date): string {
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

// ─── Entrance MDC Form ───────────────────────────────────────────────
function EntranceMdcForm({
  statuses,
  tripId,
  onSuccess,
}: {
  statuses: DeliveryStatusDetail[];
  tripId: string;
  onSuccess: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const { capturedImage, preview, openCamera, reset: resetCamera } = useCamera();
  const [submitting, setSubmitting] = useState(false);

  const first = statuses[0];
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<EntranceMdcFormData>({
    defaultValues: {
      vehiclePlate: first?.vehiclePlateVerified || '',
      driverPhone: user?.phone || '',
      hasKtp: false,
      hasSim: false,
      hasStnk: false,
      hasKir: false,
    },
  });

  const watchDocs = {
    hasKtp: watch('hasKtp'),
    hasSim: watch('hasSim'),
    hasStnk: watch('hasStnk'),
    hasKir: watch('hasKir'),
  };

  const onSubmit = async (data: EntranceMdcFormData) => {
    if (!capturedImage) {
      toast.error('Harap ambil foto truk terlebih dahulu');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Get presigned URL for truck photo
      const presignResult = await api.post<{
        url: string;
        key: string;
        bucket: string;
      }>('/uploads/presign', {
        bucket: 'truck-photos',
        contentType: capturedImage.type || 'image/jpeg',
        prefix: 'entrance',
      });

      // 2. Upload the file to presigned URL
      await fetch(presignResult.url, {
        method: 'PUT',
        body: capturedImage,
        headers: {
          'Content-Type': capturedImage.type || 'image/jpeg',
        },
      });

      // 3. Call entrance API with all DO IDs
      const deliveryOrderIds = statuses.map((s) => s.deliveryOrderId);
      await api.post(`/delivery-status/${tripId}/entrance`, {
        deliveryOrderIds,
        vehiclePlateVerified: data.vehiclePlate,
        driverPhone: data.driverPhone,
        hasKtp: data.hasKtp,
        hasSim: data.hasSim,
        hasStnk: data.hasStnk,
        hasKir: data.hasKir,
        truckPhotoKey: presignResult.key,
      });

      toast.success('Status berhasil diperbarui');
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Gagal memperbarui status');
    } finally {
      setSubmitting(false);
    }
  };

  const docItems = [
    { key: 'hasKtp' as const, label: 'KTP (Kartu Tanda Penduduk)' },
    { key: 'hasSim' as const, label: 'SIM (Surat Izin Mengemudi)' },
    { key: 'hasStnk' as const, label: 'STNK (Surat Tanda Nomor Kendaraan)' },
    { key: 'hasKir' as const, label: 'KIR (Keterangan Inspeksi Reguler)' },
  ];

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {/* Vehicle Plate */}
      <div className="space-y-1.5">
        <Label htmlFor="vehiclePlate">Nomor Plat Kendaraan *</Label>
        <Input
          id="vehiclePlate"
          placeholder="Contoh: B 1234 XYZ"
          {...register('vehiclePlate', { required: 'Nomor plat wajib diisi' })}
        />
        {errors.vehiclePlate && (
          <p className="text-xs text-destructive">{errors.vehiclePlate.message}</p>
        )}
      </div>

      {/* Driver Phone */}
      <div className="space-y-1.5">
        <Label htmlFor="driverPhone">Nomor HP Sopir *</Label>
        <Input
          id="driverPhone"
          type="tel"
          placeholder="08xxxxxxxxxx"
          {...register('driverPhone', { required: 'Nomor HP wajib diisi' })}
        />
        {errors.driverPhone && (
          <p className="text-xs text-destructive">{errors.driverPhone.message}</p>
        )}
      </div>

      {/* Document Checklist */}
      <div className="space-y-1.5">
        <Label>Kelengkapan Dokumen</Label>
        <div className="space-y-2">
          {docItems.map(({ key, label }) => (
            <label
              key={key}
              className="flex items-center gap-3 p-3 rounded-lg border cursor-pointer hover:bg-accent/50 transition-colors"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={watchDocs[key]}
                onClick={() => setValue(key, !watchDocs[key])}
                className={`flex-shrink-0 h-5 w-5 rounded border-2 flex items-center justify-center transition-colors ${
                  watchDocs[key]
                    ? 'bg-primary border-primary text-primary-foreground'
                    : 'border-muted-foreground/40'
                }`}
              >
                {watchDocs[key] && (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3 w-3"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
              <span className="text-sm">{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Truck Photo */}
      <div className="space-y-1.5">
        <Label>Foto Truk *</Label>
        {preview ? (
          <div className="space-y-2">
            <img
              src={preview}
              alt="Foto truk"
              className="w-full h-48 object-cover rounded-lg border"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                resetCamera();
                openCamera();
              }}
            >
              <Camera className="h-4 w-4 mr-2" />
              Ambil Ulang
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="w-full h-24 border-dashed"
            onClick={openCamera}
          >
            <div className="flex flex-col items-center gap-1">
              <Camera className="h-6 w-6 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Ambil Foto Truk
              </span>
            </div>
          </Button>
        )}
      </div>

      {/* Submit */}
      <Button type="submit" className="w-full h-12" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Memproses...
          </>
        ) : (
          `Konfirmasi ${STATUS_LABELS['entrance_mdc']}`
        )}
      </Button>
    </form>
  );
}

// ─── Stuffing Form ───────────────────────────────────────────────────
function StuffingForm({
  statuses,
  tripId,
  nextStatus,
  onSuccess,
}: {
  statuses: DeliveryStatusDetail[];
  tripId: string;
  nextStatus: string;
  onSuccess: () => void;
}) {
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const timestamp = new Date();
  const action = nextStatus === 'stuffing_start' ? 'start' : 'finish';

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      // Call stuffing endpoint for each affected DO
      for (const status of statuses) {
        await api.post(`/delivery-status/${tripId}/stuffing`, {
          deliveryOrderId: status.deliveryOrderId,
          action,
        });
      }

      toast.success('Status berhasil diperbarui');
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Gagal memperbarui status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Timestamp */}
      <Card>
        <CardContent className="p-3 flex items-center gap-3">
          <Clock className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <div>
            <p className="text-xs text-muted-foreground">Waktu</p>
            <p className="text-sm font-medium">{formatTimestamp(timestamp)}</p>
          </div>
        </CardContent>
      </Card>

      {/* Notes */}
      <div className="space-y-1.5">
        <Label htmlFor="notes">Catatan</Label>
        <textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan (opsional)"
          rows={3}
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
      </div>

      {/* Affected DOs */}
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">
          {statuses.length} Delivery Order akan diperbarui
        </p>
      </div>

      {/* Submit */}
      <Button
        type="button"
        className="w-full h-12"
        disabled={submitting}
        onClick={onSubmit}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Memproses...
          </>
        ) : (
          `Konfirmasi ${STATUS_LABELS[nextStatus]}`
        )}
      </Button>
    </div>
  );
}

// ─── Exit MDC Form ───────────────────────────────────────────────────
function ExitMdcForm({
  statuses,
  tripId,
  onSuccess,
}: {
  statuses: DeliveryStatusDetail[];
  tripId: string;
  onSuccess: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const first = statuses[0];
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ExitMdcFormData>({
    defaultValues: {
      exitVolume: '',
      exitVehicleNo: first?.vehiclePlateVerified || '',
      exitDriverPhone: first?.driverPhone || user?.phone || '',
    },
  });

  const onSubmit = async (data: ExitMdcFormData) => {
    setSubmitting(true);
    try {
      // Call exit endpoint for each affected DO
      for (const status of statuses) {
        await api.post(`/delivery-status/${tripId}/exit`, {
          deliveryOrderId: status.deliveryOrderId,
          volume: Number(data.exitVolume),
          vehicleNo: data.exitVehicleNo,
          driverPhone: data.exitDriverPhone,
        });
      }

      toast.success('Status berhasil diperbarui');
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Gagal memperbarui status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {/* Exit Volume */}
      <div className="space-y-1.5">
        <Label htmlFor="exitVolume">Volume Keluar (CBM) *</Label>
        <Input
          id="exitVolume"
          type="number"
          step="0.01"
          placeholder="Contoh: 25.5"
          {...register('exitVolume', {
            required: 'Volume keluar wajib diisi',
            validate: (v) => Number(v) > 0 || 'Volume harus lebih dari 0',
          })}
        />
        {errors.exitVolume && (
          <p className="text-xs text-destructive">{errors.exitVolume.message}</p>
        )}
      </div>

      {/* Exit Vehicle Plate */}
      <div className="space-y-1.5">
        <Label htmlFor="exitVehicleNo">Nomor Plat Kendaraan *</Label>
        <Input
          id="exitVehicleNo"
          placeholder="Contoh: B 1234 XYZ"
          {...register('exitVehicleNo', {
            required: 'Nomor plat wajib diisi',
          })}
        />
        {errors.exitVehicleNo && (
          <p className="text-xs text-destructive">
            {errors.exitVehicleNo.message}
          </p>
        )}
      </div>

      {/* Exit Driver Phone */}
      <div className="space-y-1.5">
        <Label htmlFor="exitDriverPhone">Nomor HP Sopir *</Label>
        <Input
          id="exitDriverPhone"
          type="tel"
          placeholder="08xxxxxxxxxx"
          {...register('exitDriverPhone', {
            required: 'Nomor HP wajib diisi',
          })}
        />
        {errors.exitDriverPhone && (
          <p className="text-xs text-destructive">
            {errors.exitDriverPhone.message}
          </p>
        )}
      </div>

      {/* Submit */}
      <Button type="submit" className="w-full h-12" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Memproses...
          </>
        ) : (
          `Konfirmasi ${STATUS_LABELS['exit_mdc']}`
        )}
      </Button>
    </form>
  );
}

// ─── Arrival Destination Form ────────────────────────────────────────
function ArrivalForm({
  statuses,
  tripId,
  onSuccess,
}: {
  statuses: DeliveryStatusDetail[];
  tripId: string;
  onSuccess: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(true);
  const timestamp = new Date();

  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolokasi tidak didukung di perangkat ini');
      setGpsLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGpsLoading(false);
      },
      (error) => {
        setGpsError(`Gagal mendapatkan lokasi: ${error.message}`);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }, []);

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      // Call arrival endpoint for each affected DO
      for (const status of statuses) {
        await api.post(`/delivery-status/${tripId}/arrival`, {
          deliveryOrderId: status.deliveryOrderId,
        });
      }

      toast.success('Status berhasil diperbarui');
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Gagal memperbarui status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* GPS Coordinates */}
      <Card>
        <CardContent className="p-3 flex items-center gap-3">
          <MapPin className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">Koordinat GPS</p>
            {gpsLoading ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span className="text-sm text-muted-foreground">
                  Mengambil lokasi...
                </span>
              </div>
            ) : gpsError ? (
              <p className="text-sm text-destructive">{gpsError}</p>
            ) : gpsCoords ? (
              <p className="text-sm font-mono">
                {gpsCoords.lat.toFixed(6)}, {gpsCoords.lng.toFixed(6)}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Timestamp */}
      <Card>
        <CardContent className="p-3 flex items-center gap-3">
          <Clock className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <div>
            <p className="text-xs text-muted-foreground">Waktu Tiba</p>
            <p className="text-sm font-medium">{formatTimestamp(timestamp)}</p>
          </div>
        </CardContent>
      </Card>

      {/* Affected DOs */}
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">
          {statuses.length} Delivery Order akan diperbarui
        </p>
      </div>

      {/* Submit */}
      <Button
        type="button"
        className="w-full h-12"
        disabled={submitting}
        onClick={onSubmit}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Memproses...
          </>
        ) : (
          `Konfirmasi ${STATUS_LABELS['arrival_destination']}`
        )}
      </Button>
    </div>
  );
}

// ─── Unloading Form ──────────────────────────────────────────────────
function UnloadingForm({
  statuses,
  tripId,
  nextStatus,
  onSuccess,
}: {
  statuses: DeliveryStatusDetail[];
  tripId: string;
  nextStatus: string;
  onSuccess: () => void;
}) {
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const timestamp = new Date();
  const action = nextStatus === 'unloading_start' ? 'start' : 'finish';

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      // Call unloading endpoint for each affected DO
      for (const status of statuses) {
        await api.post(`/delivery-status/${tripId}/unloading`, {
          deliveryOrderId: status.deliveryOrderId,
          action,
        });
      }

      toast.success('Status berhasil diperbarui');
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Gagal memperbarui status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Timestamp */}
      <Card>
        <CardContent className="p-3 flex items-center gap-3">
          <Clock className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <div>
            <p className="text-xs text-muted-foreground">Waktu</p>
            <p className="text-sm font-medium">{formatTimestamp(timestamp)}</p>
          </div>
        </CardContent>
      </Card>

      {/* Notes */}
      <div className="space-y-1.5">
        <Label htmlFor="notes">Catatan</Label>
        <textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan (opsional)"
          rows={3}
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
      </div>

      {/* Info about auto-completion */}
      {nextStatus === 'unloading_finish' && (
        <Card className="border-green-200 bg-green-50">
          <CardContent className="p-3 flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-green-600 flex-shrink-0" />
            <p className="text-sm text-green-700">
              Setelah selesai bongkar, trip akan otomatis ditandai selesai.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Affected DOs */}
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">
          {statuses.length} Delivery Order akan diperbarui
        </p>
      </div>

      {/* Submit */}
      <Button
        type="button"
        className="w-full h-12"
        disabled={submitting}
        onClick={onSubmit}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Memproses...
          </>
        ) : (
          `Konfirmasi ${STATUS_LABELS[nextStatus]}`
        )}
      </Button>
    </div>
  );
}

// ─── Completed Form ──────────────────────────────────────────────────
function CompletedForm({
  statuses,
  tripId,
  onSuccess,
}: {
  statuses: DeliveryStatusDetail[];
  tripId: string;
  onSuccess: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const timestamp = new Date();

  const onSubmit = async () => {
    setSubmitting(true);
    try {
      // The unloading finish endpoint auto-transitions to completed,
      // but if we somehow reach here directly, call unloading finish
      for (const status of statuses) {
        await api.post(`/delivery-status/${tripId}/unloading`, {
          deliveryOrderId: status.deliveryOrderId,
          action: 'finish',
        });
      }

      toast.success('Status berhasil diperbarui');
      onSuccess();
    } catch (err: any) {
      toast.error(err.message || 'Gagal memperbarui status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Timestamp */}
      <Card>
        <CardContent className="p-3 flex items-center gap-3">
          <Clock className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <div>
            <p className="text-xs text-muted-foreground">Waktu</p>
            <p className="text-sm font-medium">{formatTimestamp(timestamp)}</p>
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      <Card className="border-green-200 bg-green-50">
        <CardContent className="p-3 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-green-600 flex-shrink-0" />
          <p className="text-sm text-green-700">
            Trip akan ditandai selesai
          </p>
        </CardContent>
      </Card>

      {/* Submit */}
      <Button
        type="button"
        className="w-full h-12"
        disabled={submitting}
        onClick={onSubmit}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Memproses...
          </>
        ) : (
          `Konfirmasi ${STATUS_LABELS['completed']}`
        )}
      </Button>
    </div>
  );
}

// ─── Loading skeleton ────────────────────────────────────────────────
function SkeletonForm() {
  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 bg-muted animate-pulse rounded" />
        <div className="space-y-1.5 flex-1">
          <div className="h-5 w-40 bg-muted animate-pulse rounded" />
          <div className="h-3 w-24 bg-muted animate-pulse rounded" />
        </div>
      </div>
      <div className="h-8 w-32 bg-muted animate-pulse rounded-full" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-1.5">
          <div className="h-4 w-24 bg-muted animate-pulse rounded" />
          <div className="h-10 bg-muted animate-pulse rounded-md" />
        </div>
      ))}
      <div className="h-12 bg-muted animate-pulse rounded-md" />
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────
export function UpdateStatusPage() {
  const { tripId } = useParams({ from: '/trips/$tripId/update-status' as any });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['trip-detail', tripId],
    queryFn: () =>
      api.get<TripDetailResponse>(`/delivery-status/${tripId}`),
  });

  const handleSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ['trip-detail', tripId] });
    navigate({ to: '/trips/$tripId', params: { tripId } });
  };

  if (isLoading) {
    return <SkeletonForm />;
  }

  const statuses = data?.statuses ?? [];
  const tripCode = data?.tripCode ?? '';

  if (statuses.length === 0) {
    return (
      <div className="p-4">
        <Link
          to="/trips/$tripId"
          params={{ tripId }}
          className="inline-flex items-center text-sm text-muted-foreground mb-4"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Kembali
        </Link>
        <p className="text-muted-foreground text-center py-16">
          Data trip tidak ditemukan
        </p>
      </div>
    );
  }

  const transition = findNextTransition(statuses);

  if (!transition) {
    return (
      <div className="p-4">
        <Link
          to="/trips/$tripId"
          params={{ tripId }}
          className="inline-flex items-center text-sm text-muted-foreground mb-4"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Kembali
        </Link>
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <CheckCircle2 className="h-16 w-16 text-green-500 mb-4" />
          <p className="text-muted-foreground">
            Semua delivery order sudah selesai
          </p>
        </div>
      </div>
    );
  }

  const { nextStatus, affectedStatuses } = transition;

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto">
        {/* Header */}
        <div className="p-4 pb-2">
          <Link
            to="/trips/$tripId"
            params={{ tripId }}
            className="inline-flex items-center text-sm text-muted-foreground mb-3"
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            Kembali
          </Link>

          <h1 className="text-lg font-bold">Update Status</h1>
          <p className="text-sm text-muted-foreground">{tripCode}</p>
        </div>

        {/* Transitioning to badge */}
        <div className="px-4 pb-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              Transisi ke:
            </span>
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${getStatusBadgeClasses(nextStatus)}`}
            >
              {STATUS_LABELS[nextStatus] || nextStatus}
            </span>
          </div>
        </div>

        {/* Dynamic form based on next status */}
        <div className="px-4 pb-6">
          {nextStatus === 'entrance_mdc' && (
            <EntranceMdcForm
              statuses={affectedStatuses}
              tripId={tripId}
              onSuccess={handleSuccess}
            />
          )}

          {(nextStatus === 'stuffing_start' ||
            nextStatus === 'stuffing_finish') && (
            <StuffingForm
              statuses={affectedStatuses}
              tripId={tripId}
              nextStatus={nextStatus}
              onSuccess={handleSuccess}
            />
          )}

          {nextStatus === 'exit_mdc' && (
            <ExitMdcForm
              statuses={affectedStatuses}
              tripId={tripId}
              onSuccess={handleSuccess}
            />
          )}

          {nextStatus === 'arrival_destination' && (
            <ArrivalForm
              statuses={affectedStatuses}
              tripId={tripId}
              onSuccess={handleSuccess}
            />
          )}

          {(nextStatus === 'unloading_start' ||
            nextStatus === 'unloading_finish') && (
            <UnloadingForm
              statuses={affectedStatuses}
              tripId={tripId}
              nextStatus={nextStatus}
              onSuccess={handleSuccess}
            />
          )}

          {nextStatus === 'completed' && (
            <CompletedForm
              statuses={affectedStatuses}
              tripId={tripId}
              onSuccess={handleSuccess}
            />
          )}
        </div>
      </div>
    </div>
  );
}
