import { useState } from 'react';
import { useCamera } from '@/hooks/use-camera';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Camera, Check, CheckCheck, X, ChevronLeft, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Link, useParams } from '@tanstack/react-router';

// ── Types ──────────────────────────────────────────────────────

interface DeliveryStatusDetail {
  id: string;
  tripId: string;
  deliveryOrderId: string;
  currentStatus: string;
  vehiclePlateVerified: string | null;
  doNumber: string | null;
  distributorName: string | null;
  distributorId?: string | null;
  distributorCode: string | null;
  distributorCity: string | null;
  plantName: string | null;
}

interface TripDetailResponse {
  tripId: string;
  tripCode: string;
  statuses: DeliveryStatusDetail[];
}

interface PodRecord {
  id: string;
  deliveryOrderId: string;
  doNumber: string | null;
  tripId: string | null;
  vendorOrgId: string;
  distributorId: string | null;
  distributorName: string | null;
  vehiclePlate: string;
  documentKey: string;
  documentUrl: string | null;
  status: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  submittedBy: string;
  createdAt: string;
  updatedAt: string;
}

interface PaginatedPodResponse {
  data: PodRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface PresignResponse {
  url: string;
  key: string;
  bucket: string;
}

// ── Status Badge Helpers ───────────────────────────────────────

function getPodStatusLabel(status: string | undefined): string {
  switch (status) {
    case 'submitted':
      return 'Terkirim';
    case 'verified':
      return 'Terverifikasi';
    case 'rejected':
      return 'Ditolak';
    default:
      return 'Belum disubmit';
  }
}

function getPodStatusClasses(status: string | undefined): string {
  switch (status) {
    case 'submitted':
      return 'bg-yellow-100 text-yellow-800';
    case 'verified':
      return 'bg-green-100 text-green-800';
    case 'rejected':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-gray-100 text-gray-600';
  }
}

// ── Component ──────────────────────────────────────────────────

export function PodSubmitPage() {
  const { tripId } = useParams({ strict: false }) as { tripId: string };
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { capturedImage, preview, openCamera, reset } = useCamera();
  const [selectedDoId, setSelectedDoId] = useState<string | null>(null);

  // Fetch trip data
  const { data: tripData, isLoading: tripLoading } = useQuery({
    queryKey: ['trip-detail', tripId],
    queryFn: () => api.get<TripDetailResponse>(`/delivery-status/${tripId}`),
  });

  // Fetch existing POD submissions for this trip
  const { data: podData, isLoading: podLoading } = useQuery({
    queryKey: ['pod-status', tripId],
    queryFn: () =>
      api.get<PaginatedPodResponse>(`/pod?tripId=${tripId}&limit=100`),
  });

  // Build a map of deliveryOrderId -> PodRecord for quick lookups
  const podMap = new Map<string, PodRecord>();
  if (podData?.data) {
    for (const pod of podData.data) {
      // Keep the latest POD per DO (the first one since sorted desc)
      if (!podMap.has(pod.deliveryOrderId)) {
        podMap.set(pod.deliveryOrderId, pod);
      }
    }
  }

  const statuses = tripData?.statuses ?? [];
  const tripCode = tripData?.tripCode ?? '';

  // Auto-select the only DO if there is only one
  const effectiveSelectedDoId =
    selectedDoId ?? (statuses.length === 1 ? statuses[0].deliveryOrderId : null);

  const selectedStatus = statuses.find(
    (s) => s.deliveryOrderId === effectiveSelectedDoId
  );
  const existingPod = effectiveSelectedDoId
    ? podMap.get(effectiveSelectedDoId)
    : undefined;

  // ── Submission mutation ─────────────────────────────────────

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!capturedImage || !selectedStatus) {
        throw new Error('No photo or DO selected');
      }

      // 1. Get pre-signed URL
      const presign = await api.post<PresignResponse>('/uploads/presign', {
        bucket: 'pod-documents',
        contentType: 'image/jpeg',
        prefix: `pod/${user?.organizationId || 'unknown'}/${selectedStatus.doNumber || 'unknown'}`,
      });

      // 2. Upload photo to pre-signed URL
      const uploadRes = await fetch(presign.url, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: capturedImage,
      });

      if (!uploadRes.ok) {
        throw new Error('Gagal mengunggah foto');
      }

      // 3. Submit POD record
      const pod = await api.post<PodRecord>('/pod', {
        deliveryOrderId: selectedStatus.deliveryOrderId,
        doNumber: selectedStatus.doNumber || '',
        distributorId: selectedStatus.distributorId || undefined,
        distributorName: selectedStatus.distributorName || '',
        vehiclePlate: selectedStatus.vehiclePlateVerified || '',
        documentKey: presign.key,
        tripId,
      });

      return pod;
    },
    onSuccess: () => {
      toast.success('POD berhasil disubmit');
      reset();
      queryClient.invalidateQueries({ queryKey: ['pod-status', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-detail', tripId] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Gagal mengirim POD');
    },
  });

  // ── Loading state ───────────────────────────────────────────

  if (tripLoading || podLoading) {
    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 bg-muted animate-pulse rounded" />
          <div className="space-y-1.5 flex-1">
            <div className="h-5 w-40 bg-muted animate-pulse rounded" />
            <div className="h-3 w-24 bg-muted animate-pulse rounded" />
          </div>
        </div>
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-20 bg-muted animate-pulse rounded-lg" />
        ))}
      </div>
    );
  }

  // ── Empty state ─────────────────────────────────────────────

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
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FileText className="h-16 w-16 text-muted-foreground/40 mb-4" />
          <p className="text-muted-foreground">Data trip tidak ditemukan</p>
        </div>
      </div>
    );
  }

  // ── Determine if we need the DO selector ────────────────────

  const showDoSelector = statuses.length > 1;

  // Check if the selected DO already has a submitted/verified POD
  const hasExistingPod =
    existingPod &&
    (existingPod.status === 'submitted' || existingPod.status === 'verified');
  const isRejected = existingPod?.status === 'rejected';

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

          <h1 className="text-lg font-bold">Submit POD</h1>
          <p className="text-sm text-muted-foreground">{tripCode}</p>
        </div>

        {/* DO Selector */}
        {showDoSelector && (
          <div className="px-4 pb-4">
            <h2 className="text-sm font-semibold mb-2">Pilih Delivery Order</h2>
            <div className="space-y-2">
              {statuses.map((status) => {
                const pod = podMap.get(status.deliveryOrderId);
                const isSelected =
                  status.deliveryOrderId === effectiveSelectedDoId;

                return (
                  <Card
                    key={status.deliveryOrderId}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-primary ring-1 ring-primary'
                        : 'hover:border-muted-foreground/30'
                    }`}
                    onClick={() => {
                      setSelectedDoId(status.deliveryOrderId);
                      reset();
                    }}
                  >
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">
                          {status.doNumber || '-'}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${getPodStatusClasses(pod?.status)}`}
                        >
                          {getPodStatusLabel(pod?.status)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {status.distributorName || '-'}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected DO Content */}
        {effectiveSelectedDoId && selectedStatus && (
          <div className="px-4 pb-6">
            {/* Already Submitted Display */}
            {hasExistingPod && (
              <div className="flex flex-col items-center justify-center py-8 text-center space-y-3">
                {existingPod.status === 'submitted' && (
                  <>
                    <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
                      <Check className="h-8 w-8 text-green-600" />
                    </div>
                    <p className="text-green-700 font-semibold">POD Terkirim</p>
                    <p className="text-sm text-muted-foreground">
                      Menunggu verifikasi
                    </p>
                  </>
                )}
                {existingPod.status === 'verified' && (
                  <>
                    <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
                      <CheckCheck className="h-8 w-8 text-green-600" />
                    </div>
                    <p className="text-green-700 font-semibold">
                      POD Terverifikasi
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Rejected Display */}
            {isRejected && (
              <div className="flex flex-col items-center justify-center py-8 text-center space-y-3">
                <div className="h-16 w-16 rounded-full bg-red-100 flex items-center justify-center">
                  <X className="h-8 w-8 text-red-600" />
                </div>
                <p className="text-red-700 font-semibold">POD Ditolak</p>
                {existingPod?.rejectionReason && (
                  <p className="text-sm text-muted-foreground">
                    {existingPod.rejectionReason}
                  </p>
                )}
              </div>
            )}

            {/* Photo Capture Section (show when no existing submission, or rejected for re-submit) */}
            {(!existingPod || isRejected) && (
              <>
                {/* Camera zone */}
                <div className="mb-4">
                  {!preview ? (
                    <button
                      type="button"
                      onClick={openCamera}
                      className="w-full h-48 border-2 border-dashed border-muted-foreground/30 rounded-lg flex flex-col items-center justify-center gap-3 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                    >
                      <Camera className="h-12 w-12" />
                      <span className="text-sm font-medium">
                        Ambil Foto POD
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-lg overflow-hidden border">
                        <img
                          src={preview}
                          alt="POD Preview"
                          className="w-full h-48 object-cover"
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          reset();
                          openCamera();
                        }}
                      >
                        Ambil Ulang
                      </Button>
                    </div>
                  )}
                </div>

                {/* Submit / Re-submit button */}
                <Button
                  className="w-full h-12"
                  disabled={!capturedImage || submitMutation.isPending}
                  onClick={() => submitMutation.mutate()}
                >
                  {submitMutation.isPending
                    ? 'Mengirim...'
                    : isRejected
                      ? 'Submit Ulang'
                      : 'Submit POD'}
                </Button>
              </>
            )}
          </div>
        )}

        {/* Prompt to select a DO if nothing is selected */}
        {!effectiveSelectedDoId && showDoSelector && (
          <div className="px-4 pb-6">
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FileText className="h-12 w-12 text-muted-foreground/40 mb-3" />
              <p className="text-muted-foreground text-sm">
                Pilih Delivery Order di atas untuk submit POD
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
