import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Circle,
  Package,
  FileText,
} from 'lucide-react';
import { api } from '@/lib/api';
import { relativeTime } from '@/lib/utils';
import {
  STATUS_LABELS,
  STATUS_ORDER,
  getStatusBadgeClasses,
  getNextStatus,
} from '@/lib/constants';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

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

// Map status to the corresponding timestamp field
const STATUS_TIMESTAMP_FIELD: Record<string, keyof DeliveryStatusDetail> = {
  planned: 'createdAt',
  entrance_mdc: 'entranceMdcAt',
  stuffing_start: 'stuffingStartAt',
  stuffing_finish: 'stuffingFinishAt',
  exit_mdc: 'exitMdcAt',
  arrival_destination: 'arrivalAt',
  unloading_start: 'unloadingStartAt',
  unloading_finish: 'unloadingFinishAt',
  completed: 'completedAt',
};

function getFurthestStatusIndex(statuses: DeliveryStatusDetail[]): number {
  let maxIdx = -1;
  for (const s of statuses) {
    const idx = STATUS_ORDER.indexOf(s.currentStatus);
    if (idx > maxIdx) {
      maxIdx = idx;
    }
  }
  return maxIdx;
}

function getTimestampForStage(
  statuses: DeliveryStatusDetail[],
  stage: string,
): string | null {
  const field = STATUS_TIMESTAMP_FIELD[stage];
  if (!field) return null;

  // Return the first non-null timestamp for this stage across all DOs
  for (const s of statuses) {
    const val = s[field];
    if (val) return val as string;
  }
  return null;
}

function SkeletonDetail() {
  return (
    <div className="p-4 space-y-4">
      {/* Header skeleton */}
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 bg-muted animate-pulse rounded" />
        <div className="space-y-1.5 flex-1">
          <div className="h-5 w-32 bg-muted animate-pulse rounded" />
          <div className="h-3 w-24 bg-muted animate-pulse rounded" />
        </div>
      </div>
      {/* Progress bar skeleton */}
      <div className="h-4 bg-muted animate-pulse rounded-full" />
      {/* Stepper skeleton */}
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="h-8 w-8 bg-muted animate-pulse rounded-full" />
          <div className="h-4 w-36 bg-muted animate-pulse rounded" />
        </div>
      ))}
    </div>
  );
}

function StepperStage({
  stage,
  stageIndex,
  currentStageIndex,
  timestamp,
  isLast,
}: {
  stage: string;
  stageIndex: number;
  currentStageIndex: number;
  timestamp: string | null;
  isLast: boolean;
}) {
  const isDone = stageIndex <= currentStageIndex;
  const isCurrent = stageIndex === currentStageIndex;
  const isFuture = stageIndex > currentStageIndex;

  return (
    <div className="flex items-stretch">
      {/* Left column: icon + connecting line */}
      <div className="flex flex-col items-center mr-3">
        {/* Circle icon */}
        <div
          className={`flex items-center justify-center rounded-full flex-shrink-0 ${
            isCurrent
              ? 'h-9 w-9 bg-primary text-primary-foreground'
              : isDone
                ? 'h-8 w-8 bg-green-500 text-white'
                : 'h-8 w-8 bg-muted text-muted-foreground'
          }`}
        >
          {isDone && !isCurrent ? (
            <Check className="h-4 w-4" />
          ) : isCurrent ? (
            <ChevronRight className="h-5 w-5" />
          ) : (
            <Circle className="h-4 w-4" />
          )}
        </div>

        {/* Vertical connecting line */}
        {!isLast && (
          <div
            className={`w-0.5 flex-1 min-h-[16px] ${
              stageIndex < currentStageIndex ? 'bg-green-500' : 'bg-muted'
            }`}
          />
        )}
      </div>

      {/* Right column: label + timestamp */}
      <div className={`pb-4 ${isLast ? 'pb-0' : ''}`}>
        <span
          className={`text-sm font-medium ${
            isCurrent
              ? 'text-primary font-semibold'
              : isDone
                ? 'text-foreground'
                : 'text-muted-foreground'
          }`}
        >
          {STATUS_LABELS[stage] || stage}
        </span>
        {isDone && timestamp && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {relativeTime(timestamp)}
          </p>
        )}
      </div>
    </div>
  );
}

function DOCard({ status }: { status: DeliveryStatusDetail }) {
  return (
    <Card>
      <CardContent className="p-3 space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sm">
            {status.doNumber || '-'}
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(status.currentStatus)}`}
          >
            {STATUS_LABELS[status.currentStatus] || status.currentStatus}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {status.plantName || '-'} &rarr; {status.distributorName || '-'}
          {status.distributorCity ? `, ${status.distributorCity}` : ''}
        </p>
        <p className="text-xs text-muted-foreground">
          Volume: {status.volumeCbm ? `${Number(status.volumeCbm).toFixed(1)} CBM` : '-'} | Weight:{' '}
          {status.weightKg ? `${Number(status.weightKg).toFixed(1)} KG` : '-'}
        </p>
      </CardContent>
    </Card>
  );
}

export function TripDetailPage() {
  const { tripId } = useParams({ strict: false }) as { tripId: string };

  const { data, isLoading } = useQuery({
    queryKey: ['trip-detail', tripId],
    queryFn: () =>
      api.get<TripDetailResponse>(`/delivery-status/${tripId}`),
  });

  if (isLoading) {
    return <SkeletonDetail />;
  }

  const statuses = data?.statuses ?? [];
  const tripCode = data?.tripCode ?? '';

  if (statuses.length === 0) {
    return (
      <div className="p-4">
        <Link to="/trips" className="inline-flex items-center text-sm text-muted-foreground mb-4">
          <ChevronLeft className="h-4 w-4 mr-1" />
          Kembali
        </Link>
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Package className="h-16 w-16 text-muted-foreground/40 mb-4" />
          <p className="text-muted-foreground">Trip tidak ditemukan</p>
        </div>
      </div>
    );
  }

  const first = statuses[0];
  const vehiclePlate = first.vehiclePlateVerified || '-';
  const doCount = statuses.length;

  // Determine the furthest status index across all DOs
  const furthestStatusIndex = getFurthestStatusIndex(statuses);
  const furthestStatus = STATUS_ORDER[furthestStatusIndex] || 'planned';
  const nextStatus = getNextStatus(furthestStatus);

  // All DOs completed check
  const allCompleted = statuses.every((s) => s.currentStatus === 'completed');

  // Progress calculation
  const stagesComplete = furthestStatusIndex + 1;
  const totalStages = STATUS_ORDER.length; // 9
  const progressPercent = Math.round((stagesComplete / totalStages) * 100);

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto">
        {/* Header */}
        <div className="p-4 pb-2">
          <Link
            to="/trips"
            className="inline-flex items-center text-sm text-muted-foreground mb-3"
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            Kembali
          </Link>

          <h1 className="text-lg font-bold">{tripCode}</h1>
          <p className="text-sm text-muted-foreground">
            {vehiclePlate} &middot; {doCount} Delivery Order
          </p>
        </div>

        {/* Progress bar */}
        <div className="px-4 pb-4">
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-green-500 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              {stagesComplete}/{totalStages}
            </span>
          </div>
        </div>

        {/* Stepper */}
        <div className="px-4 pb-4">
          {STATUS_ORDER.map((stage, index) => (
            <StepperStage
              key={stage}
              stage={stage}
              stageIndex={index}
              currentStageIndex={furthestStatusIndex}
              timestamp={getTimestampForStage(statuses, stage)}
              isLast={index === STATUS_ORDER.length - 1}
            />
          ))}
        </div>

        {/* Update Status button */}
        {!allCompleted && nextStatus && (
          <div className="px-4 pb-4">
            <Link
              to="/trips/$tripId/update-status"
              params={{ tripId }}
            >
              <Button className="w-full" size="lg">
                Update ke: {STATUS_LABELS[nextStatus] || nextStatus}
              </Button>
            </Link>
          </div>
        )}

        {/* Delivery Orders section */}
        <div className="px-4 pb-4">
          <div className="flex items-center gap-2 mb-3">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">
              Delivery Orders ({doCount})
            </h2>
          </div>
          <div className="space-y-2">
            {statuses.map((status) => (
              <DOCard key={status.id} status={status} />
            ))}
          </div>
        </div>

        {/* Submit POD button - only when all DOs are completed */}
        {allCompleted && (
          <div className="px-4 pb-6">
            <Link
              to="/trips/$tripId/pod"
              params={{ tripId }}
            >
              <Button
                variant="outline"
                className="w-full border-green-500 text-green-600 hover:bg-green-50"
                size="lg"
              >
                Submit POD
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
