import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Truck,
  Package,
  LogOut as ExitIcon,
  MapPin,
  Loader2,
  Check,
  X,
  Eye,
  ClipboardCheck,
  AlertTriangle,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DeliveryOrder {
  doId: string;
  doNumber: string;
  category: string;
  distributorName: string | null;
  receiptId: string | null;
  receiptStatus: string | null;
  volumeCbm: number | null;
  weightKg: number | null;
  pieceCount: number | null;
  plantName: string | null;
}

interface TripStatus {
  tripId: string;
  tripCode: string;
  category: string;
  currentStatus: string;
  vehiclePlate: string | null;
  driverPhone: string | null;
  distributorName: string | null;
  deliveryOrders: DeliveryOrder[];
  documents: {
    ktp: boolean;
    sim: boolean;
    stnk: boolean;
    kir: boolean;
  } | null;
  truckPhotoKey: string | null;
  volume: number | null;
  createdAt: string;
}

interface DeliveryStatusListResponse {
  data: TripStatus[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: {
    entrance_mdc: number;
    stuffing: number;
    exit_mdc: number;
  };
  receiverStats: {
    arriving_today: number;
    pending_receipt: number;
    completed_today: number;
  } | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_STEPS = [
  { key: 'entrance_mdc', label: 'Entrance MDC' },
  { key: 'stuffing_start', label: 'Stuffing Start' },
  { key: 'stuffing_finish', label: 'Stuffing Finish' },
  { key: 'exit_mdc', label: 'Exit MDC' },
  { key: 'arrival_destination', label: 'Arrival' },
  { key: 'unloading_start', label: 'Unloading Start' },
  { key: 'unloading_finish', label: 'Unloading Finish' },
  { key: 'completed', label: 'Completed' },
] as const;

const categories = ['GT_LAND', 'GT_SEA', 'MT', 'STO'] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getStepIndex(statusKey: string): number {
  return STATUS_STEPS.findIndex((s) => s.key === statusKey);
}

function getNextAction(currentStatus: string): {
  label: string;
  endpoint: string;
  dialogType: 'entrance' | 'stuffing' | 'exit' | 'arrival' | 'unloading' | null;
} | null {
  switch (currentStatus) {
    case 'pending':
      return { label: 'Record Entrance', endpoint: 'entrance', dialogType: 'entrance' };
    case 'entrance_mdc':
      return { label: 'Record Stuffing Start', endpoint: 'stuffing', dialogType: 'stuffing' };
    case 'stuffing_start':
      return { label: 'Record Stuffing Finish', endpoint: 'stuffing', dialogType: 'stuffing' };
    case 'stuffing_finish':
      return { label: 'Record Exit', endpoint: 'exit', dialogType: 'exit' };
    case 'exit_mdc':
      return { label: 'Record Arrival', endpoint: 'arrival', dialogType: 'arrival' };
    case 'arrival_destination':
      return { label: 'Record Unloading Start', endpoint: 'unloading', dialogType: 'unloading' };
    case 'unloading_start':
      return { label: 'Record Unloading Finish', endpoint: 'unloading', dialogType: 'unloading' };
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Form types
// ---------------------------------------------------------------------------

interface EntranceFormValues {
  selectedDOs: string[];
  vehiclePlateVerified: string;
  driverPhone: string;
  hasKtp: boolean;
  hasSim: boolean;
  hasStnk: boolean;
  hasKir: boolean;
  truckPhotoKey: string;
}

interface StuffingFormValues {
  deliveryOrderId: string;
  action: 'start' | 'finish';
}

interface ExitFormValues {
  deliveryOrderId: string;
  volume: string;
  vehicleNo: string;
  driverPhone: string;
}

interface ReceiveFormValues {
  status: 'accepted' | 'partial' | 'rejected';
  receivedQuantity: string;
  damagedQuantity: string;
  missingQuantity: string;
  reason: string;
}

// ---------------------------------------------------------------------------
// Progress Stepper
// ---------------------------------------------------------------------------

function ProgressStepper({ currentStatus }: { currentStatus: string }) {
  const currentIndex = getStepIndex(currentStatus);

  return (
    <div className="flex items-center gap-1 overflow-x-auto py-2">
      {STATUS_STEPS.map((step, index) => {
        const isActive = index <= currentIndex;
        return (
          <div key={step.key} className="flex items-center">
            <div className="flex flex-col items-center">
              <div
                className={`h-3 w-3 rounded-full ${
                  isActive ? 'bg-green-500' : 'bg-gray-300'
                }`}
              />
              <span
                className={`text-[10px] mt-1 whitespace-nowrap ${
                  isActive ? 'text-green-700 font-medium' : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
            </div>
            {index < STATUS_STEPS.length - 1 && (
              <div
                className={`h-0.5 w-4 mx-0.5 mt-[-12px] ${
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
// Document Checklist
// ---------------------------------------------------------------------------

function DocumentChecklist({
  documents,
}: {
  documents: { ktp: boolean; sim: boolean; stnk: boolean; kir: boolean } | null;
}) {
  if (!documents) return null;
  const items = [
    { label: 'KTP', value: documents.ktp },
    { label: 'SIM', value: documents.sim },
    { label: 'STNK', value: documents.stnk },
    { label: 'KIR', value: documents.kir },
  ];

  return (
    <div className="flex gap-3 text-sm">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1">
          {item.value ? (
            <Check className="h-3.5 w-3.5 text-green-600" />
          ) : (
            <X className="h-3.5 w-3.5 text-red-500" />
          )}
          {item.label}
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trip Card
// ---------------------------------------------------------------------------

function TripCard({
  trip,
  onAction,
  isReceiver,
  onReceive,
}: {
  trip: TripStatus;
  onAction: (trip: TripStatus, action: ReturnType<typeof getNextAction>) => void;
  isReceiver?: boolean;
  onReceive?: (tripId: string, doItem: DeliveryOrder) => void;
}) {
  const nextAction = getNextAction(trip.currentStatus);
  const doNumbers = trip.deliveryOrders.map((d) => d.doNumber).join(', ');

  return (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium">{trip.tripCode}</CardTitle>
          <Badge
            variant="secondary"
            className={
              trip.currentStatus === 'completed'
                ? 'bg-green-100 text-green-800'
                : 'bg-blue-100 text-blue-800'
            }
          >
            {trip.currentStatus.replace(/_/g, ' ')}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground mt-1">
          <span>DO: {doNumbers || '-'}</span>
          <span>Vehicle: {trip.vehiclePlate || '-'}</span>
          <span>Driver: {trip.driverPhone || '-'}</span>
          <span>Distributor: {trip.distributorName || '-'}</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Progress stepper */}
        <ProgressStepper currentStatus={trip.currentStatus} />

        {/* Document checklist + truck photo */}
        <div className="flex items-center justify-between">
          <DocumentChecklist documents={trip.documents} />
          {trip.truckPhotoKey && (
            <span className="text-sm text-blue-600 flex items-center gap-1 cursor-pointer hover:underline">
              <Eye className="h-3.5 w-3.5" />
              View Photo
            </span>
          )}
        </div>

        {/* Delivery Orders detail (receiver view) */}
        {isReceiver && (
          <div className="space-y-2">
            {trip.deliveryOrders.map((doItem) => (
              <div key={doItem.doId} className="border rounded-md p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{doItem.doNumber}</span>
                    <Badge variant="outline" className="text-xs">{doItem.category?.replace('_', ' ')}</Badge>
                    {doItem.receiptStatus && (
                      <Badge
                        variant="secondary"
                        className={
                          doItem.receiptStatus === 'accepted'
                            ? 'bg-green-100 text-green-800'
                            : doItem.receiptStatus === 'partial'
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-red-100 text-red-800'
                        }
                      >
                        {doItem.receiptStatus}
                      </Badge>
                    )}
                  </div>
                  {!doItem.receiptStatus && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onReceive?.(trip.tripId, doItem)}
                    >
                      Receive
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                  {doItem.plantName && <span>Plant: {doItem.plantName}</span>}
                  {doItem.distributorName && <span>Dist: {doItem.distributorName}</span>}
                  {doItem.volumeCbm != null && <span>{doItem.volumeCbm} CBM</span>}
                  {doItem.weightKg != null && <span>{doItem.weightKg} KG</span>}
                  {doItem.pieceCount != null && <span>{doItem.pieceCount} pcs</span>}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Action button */}
        {!isReceiver && nextAction && (
          <Button size="sm" onClick={() => onAction(trip, nextAction)}>
            {nextAction.label}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Entrance Dialog
// ---------------------------------------------------------------------------

function EntranceDialog({
  open,
  trip,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  trip: TripStatus | null;
  onClose: () => void;
  onSubmit: (tripId: string, data: EntranceFormValues) => void;
  isPending: boolean;
}) {
  const { register, handleSubmit, reset, setValue, watch } = useForm<EntranceFormValues>({
    defaultValues: {
      selectedDOs: [],
      vehiclePlateVerified: '',
      driverPhone: '',
      hasKtp: false,
      hasSim: false,
      hasStnk: false,
      hasKir: false,
      truckPhotoKey: '',
    },
  });

  const selectedDOs = watch('selectedDOs');

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFormSubmit = (data: EntranceFormValues) => {
    if (!trip) return;
    onSubmit(trip.tripId, data);
    reset();
  };

  const handleDOToggle = (doId: string) => {
    const current = selectedDOs || [];
    if (current.includes(doId)) {
      setValue(
        'selectedDOs',
        current.filter((id) => id !== doId)
      );
    } else {
      setValue('selectedDOs', [...current, doId]);
    }
  };

  if (!trip) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Record Entrance - {trip.tripCode}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          {/* DO multi-select */}
          <div className="space-y-2">
            <Label>Delivery Orders</Label>
            <div className="space-y-1 max-h-32 overflow-y-auto border rounded-md p-2">
              {trip.deliveryOrders.map((doItem) => (
                <label
                  key={doItem.doId}
                  className="flex items-center gap-2 text-sm cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedDOs?.includes(doItem.doId) || false}
                    onChange={() => handleDOToggle(doItem.doId)}
                    className="rounded"
                  />
                  {doItem.doNumber}
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Vehicle No</Label>
              <Input {...register('vehiclePlateVerified')} placeholder="B 1234 XYZ" />
            </div>
            <div className="space-y-2">
              <Label>Driver Phone</Label>
              <Input {...register('driverPhone')} placeholder="08xxxxxxxxxx" />
            </div>
          </div>

          {/* Document checklist */}
          <div className="space-y-2">
            <Label>Document Checklist</Label>
            <div className="grid grid-cols-2 gap-3">
              {(['hasKtp', 'hasSim', 'hasStnk', 'hasKir'] as const).map((doc) => (
                <div key={doc} className="space-y-1">
                  <span className="text-sm font-medium uppercase">{doc.replace('has', '')}</span>
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-1.5 text-sm">
                      <input
                        type="radio"
                        value="true"
                        {...register(doc, {
                          setValueAs: (v: string) => v === 'true',
                        })}
                      />
                      Ada
                    </label>
                    <label className="flex items-center gap-1.5 text-sm">
                      <input
                        type="radio"
                        value="false"
                        defaultChecked
                        {...register(doc, {
                          setValueAs: (v: string) => v === 'true',
                        })}
                      />
                      Tidak Ada
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Truck photo placeholder */}
          <div className="space-y-2">
            <Label>Truck Photo (S3 Key)</Label>
            <Input {...register('truckPhotoKey')} placeholder="uploads/truck-photo.jpg" />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Stuffing Dialog
// ---------------------------------------------------------------------------

function StuffingDialog({
  open,
  trip,
  stuffingAction,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  trip: TripStatus | null;
  stuffingAction: 'start' | 'finish';
  onClose: () => void;
  onSubmit: (tripId: string, data: StuffingFormValues) => void;
  isPending: boolean;
}) {
  const handleClose = () => {
    onClose();
  };

  const handleFormSubmit = () => {
    if (!trip) return;
    onSubmit(trip.tripId, { deliveryOrderId: trip.deliveryOrders[0]?.doId || '', action: stuffingAction });
  };

  if (!trip) return null;

  const doNumbers = trip.deliveryOrders.map((d) => d.doNumber).join(', ');

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Record Stuffing {stuffingAction === 'start' ? 'Start' : 'Finish'} -{' '}
            {trip.tripCode}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-sm">
            <span className="text-muted-foreground">DO Numbers:</span> {doNumbers || '-'}
          </div>
          <div className="text-sm">
            <span className="text-muted-foreground">Action:</span>{' '}
            {stuffingAction === 'start' ? 'Start Stuffing' : 'Finish Stuffing'}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button onClick={handleFormSubmit} disabled={isPending}>
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Exit Dialog
// ---------------------------------------------------------------------------

function ExitDialog({
  open,
  trip,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  trip: TripStatus | null;
  onClose: () => void;
  onSubmit: (tripId: string, data: ExitFormValues) => void;
  isPending: boolean;
}) {
  const { register, handleSubmit, reset } = useForm<ExitFormValues>({
    defaultValues: {
      deliveryOrderId: '',
      volume: '',
      vehicleNo: '',
      driverPhone: '',
    },
  });

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFormSubmit = (data: ExitFormValues) => {
    if (!trip) return;
    onSubmit(trip.tripId, { ...data, deliveryOrderId: trip.deliveryOrders[0]?.doId || '' });
    reset();
  };

  if (!trip) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record Exit - {trip.tripCode}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label>Volume</Label>
            <Input
              type="number"
              step="0.01"
              {...register('volume')}
              placeholder="Volume (CBM)"
            />
          </div>
          <div className="space-y-2">
            <Label>Vehicle No</Label>
            <Input {...register('vehicleNo')} placeholder="B 1234 XYZ" />
          </div>
          <div className="space-y-2">
            <Label>Driver Phone</Label>
            <Input {...register('driverPhone')} placeholder="08xxxxxxxxxx" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Simple Confirm Dialog (Arrival / Unloading)
// ---------------------------------------------------------------------------

function SimpleActionDialog({
  open,
  trip,
  actionLabel,
  onClose,
  onConfirm,
  isPending,
}: {
  open: boolean;
  trip: TripStatus | null;
  actionLabel: string;
  onClose: () => void;
  onConfirm: (tripId: string) => void;
  isPending: boolean;
}) {
  if (!trip) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {actionLabel} - {trip.tripCode}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Are you sure you want to record this event?
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(trip.tripId)} disabled={isPending}>
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Receive Delivery Dialog
// ---------------------------------------------------------------------------

function ReceiveDialog({
  open,
  doItem,
  tripId,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  doItem: DeliveryOrder | null;
  tripId: string | null;
  onClose: () => void;
  onSubmit: (doId: string, tripId: string, data: ReceiveFormValues) => void;
  isPending: boolean;
}) {
  const { register, handleSubmit, reset, watch } = useForm<ReceiveFormValues>({
    defaultValues: {
      status: 'accepted',
      receivedQuantity: '',
      damagedQuantity: '',
      missingQuantity: '',
      reason: '',
    },
  });

  const receiveStatus = watch('status');

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFormSubmit = (data: ReceiveFormValues) => {
    if (!doItem || !tripId) return;
    onSubmit(doItem.doId, tripId, data);
    reset();
  };

  if (!doItem || !tripId) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Receive Delivery - {doItem.doNumber}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          {/* Status selection */}
          <div className="space-y-2">
            <Label>Receiving Status</Label>
            <div className="flex gap-4">
              {(['accepted', 'partial', 'rejected'] as const).map((s) => (
                <label key={s} className="flex items-center gap-1.5 text-sm cursor-pointer">
                  <input type="radio" value={s} {...register('status')} />
                  <span className="capitalize">{s}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Received quantity */}
          <div className="space-y-2">
            <Label>Received Quantity</Label>
            <Input {...register('receivedQuantity')} placeholder="e.g. 80 of 100 cases" />
          </div>

          {/* Damaged/Missing - shown for partial/rejected */}
          {(receiveStatus === 'partial' || receiveStatus === 'rejected') && (
            <>
              <div className="space-y-2">
                <Label>Damaged Quantity</Label>
                <Input {...register('damagedQuantity')} placeholder="e.g. 15 cases" />
              </div>
              <div className="space-y-2">
                <Label>Missing Quantity</Label>
                <Input {...register('missingQuantity')} placeholder="e.g. 5 cases" />
              </div>
              <div className="space-y-2">
                <Label>Reason *</Label>
                <textarea
                  {...register('reason')}
                  className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  placeholder="Describe the issue..."
                />
              </div>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Receipt
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function DeliveryStatusPage() {
  const [category, setCategory] = useState<string>('GT_LAND');
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const { user } = useAuthStore();
  const isReceiver = user?.role === 'receiver_manager' || user?.role === 'receiver_assistant';

  // Dialog state
  const [entranceOpen, setEntranceOpen] = useState(false);
  const [stuffingOpen, setStuffingOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [simpleDialogOpen, setSimpleDialogOpen] = useState(false);

  const [selectedTrip, setSelectedTrip] = useState<TripStatus | null>(null);
  const [stuffingAction, setStuffingAction] = useState<'start' | 'finish'>('start');
  const [simpleActionLabel, setSimpleActionLabel] = useState('');
  const [simpleActionEndpoint, setSimpleActionEndpoint] = useState('');
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [selectedDO, setSelectedDO] = useState<DeliveryOrder | null>(null);
  const [selectedTripIdForReceive, setSelectedTripIdForReceive] = useState<string | null>(null);

  // Fetch list
  const { data, isLoading } = useQuery({
    queryKey: ['delivery-status', { category, page }],
    queryFn: () =>
      api.get<DeliveryStatusListResponse>(
        `/delivery-status?category=${category}&page=${page}&limit=20`
      ),
  });

  // Mutations
  const entranceMutation = useMutation({
    mutationFn: ({
      tripId,
      body,
    }: {
      tripId: string;
      body: EntranceFormValues;
    }) =>
      api.post(`/delivery-status/${tripId}/entrance`, {
        deliveryOrderIds: body.selectedDOs,
        vehiclePlateVerified: body.vehiclePlateVerified,
        driverPhone: body.driverPhone,
        hasKtp: body.hasKtp,
        hasSim: body.hasSim,
        hasStnk: body.hasStnk,
        hasKir: body.hasKir,
        truckPhotoKey: body.truckPhotoKey || '',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-status'] });
      setEntranceOpen(false);
      setSelectedTrip(null);
    },
  });

  const stuffingMutation = useMutation({
    mutationFn: ({
      tripId,
      body,
    }: {
      tripId: string;
      body: StuffingFormValues;
    }) => api.post(`/delivery-status/${tripId}/stuffing`, { deliveryOrderId: body.deliveryOrderId, action: body.action }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-status'] });
      setStuffingOpen(false);
      setSelectedTrip(null);
    },
  });

  const exitMutation = useMutation({
    mutationFn: ({
      tripId,
      body,
    }: {
      tripId: string;
      body: ExitFormValues;
    }) =>
      api.post(`/delivery-status/${tripId}/exit`, {
        deliveryOrderId: body.deliveryOrderId,
        volume: body.volume ? Number(body.volume) : 0,
        vehicleNo: body.vehicleNo,
        driverPhone: body.driverPhone,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-status'] });
      setExitOpen(false);
      setSelectedTrip(null);
    },
  });

  const simpleActionMutation = useMutation({
    mutationFn: ({ tripId, endpoint, body }: { tripId: string; endpoint: string; body: Record<string, unknown> }) =>
      api.post(`/delivery-status/${tripId}/${endpoint}`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-status'] });
      setSimpleDialogOpen(false);
      setSelectedTrip(null);
    },
  });

  const receiveMutation = useMutation({
    mutationFn: ({
      doId,
      tripId,
      body,
    }: {
      doId: string;
      tripId: string;
      body: ReceiveFormValues;
    }) =>
      api.post(`/delivery-status/${tripId}/receive`, {
        deliveryOrderId: doId,
        status: body.status,
        receivedQuantity: body.receivedQuantity || undefined,
        damagedQuantity: body.damagedQuantity || undefined,
        missingQuantity: body.missingQuantity || undefined,
        reason: body.reason || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['delivery-status'] });
      setReceiveOpen(false);
      setSelectedDO(null);
      setSelectedTripIdForReceive(null);
    },
  });

  // Handlers
  const handleAction = (
    trip: TripStatus,
    action: ReturnType<typeof getNextAction>
  ) => {
    if (!action) return;
    setSelectedTrip(trip);

    switch (action.dialogType) {
      case 'entrance':
        setEntranceOpen(true);
        break;
      case 'stuffing':
        setStuffingAction(
          trip.currentStatus === 'entrance_mdc' ? 'start' : 'finish'
        );
        setStuffingOpen(true);
        break;
      case 'exit':
        setExitOpen(true);
        break;
      case 'arrival':
        setSimpleActionLabel(action.label);
        setSimpleActionEndpoint(action.endpoint);
        setSimpleDialogOpen(true);
        break;
      case 'unloading':
        setSimpleActionLabel(action.label);
        setSimpleActionEndpoint(action.endpoint);
        setSimpleDialogOpen(true);
        break;
    }
  };

  const handleEntranceSubmit = (tripId: string, formData: EntranceFormValues) => {
    entranceMutation.mutate({ tripId, body: formData });
  };

  const handleStuffingSubmit = (tripId: string, formData: StuffingFormValues) => {
    stuffingMutation.mutate({ tripId, body: formData });
  };

  const handleExitSubmit = (tripId: string, formData: ExitFormValues) => {
    exitMutation.mutate({ tripId, body: formData });
  };

  const handleSimpleAction = (tripId: string) => {
    const doId = selectedTrip?.deliveryOrders[0]?.doId || '';
    if (simpleActionEndpoint === 'arrival') {
      simpleActionMutation.mutate({ tripId, endpoint: 'arrival', body: { deliveryOrderId: doId } });
    } else {
      const action = selectedTrip?.currentStatus === 'arrival_destination' ? 'start' : 'finish';
      simpleActionMutation.mutate({ tripId, endpoint: 'unloading', body: { deliveryOrderId: doId, action } });
    }
  };

  const handleReceiveSubmit = (doId: string, tripId: string, formData: ReceiveFormValues) => {
    receiveMutation.mutate({ doId, tripId, body: formData });
  };

  const handleReceiveClick = (tripId: string, doItem: DeliveryOrder) => {
    setSelectedTripIdForReceive(tripId);
    setSelectedDO(doItem);
    setReceiveOpen(true);
  };

  const trips = data?.data || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;
  const stats = data?.stats || { entrance_mdc: 0, stuffing: 0, exit_mdc: 0 };

  return (
    <div className="space-y-6">
      {/* Header */}
      <h1 className="text-2xl font-bold">Delivery Status</h1>

      {/* Category toggle */}
      <div className="flex gap-2">
        {categories.map((cat) => (
          <Button
            key={cat}
            variant={category === cat ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setCategory(cat);
              setPage(1);
            }}
          >
            {cat.replace('_', ' ')}
          </Button>
        ))}
      </div>

      {/* Status step cards */}
      {isReceiver ? (
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-blue-100 p-2">
                <Truck className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Arriving</p>
                <p className="text-2xl font-bold">{data?.receiverStats?.arriving_today ?? 0}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-orange-100 p-2">
                <AlertTriangle className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Pending Receipt</p>
                <p className="text-2xl font-bold">{data?.receiverStats?.pending_receipt ?? 0}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-green-100 p-2">
                <ClipboardCheck className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Completed Today</p>
                <p className="text-2xl font-bold">{data?.receiverStats?.completed_today ?? 0}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-blue-100 p-2">
                <Truck className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Entrance MDC</p>
                <p className="text-2xl font-bold">{stats.entrance_mdc}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-orange-100 p-2">
                <Package className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Stuffing</p>
                <p className="text-2xl font-bold">{stats.stuffing}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-green-100 p-2">
                <ExitIcon className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Exit MDC</p>
                <p className="text-2xl font-bold">{stats.exit_mdc}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Trip cards */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">Loading...</span>
        </div>
      ) : trips.length === 0 ? (
        <p className="text-center py-8 text-muted-foreground">
          No trips found for {category.replace('_', ' ')}
        </p>
      ) : (
        trips.map((trip) => (
          <TripCard
            key={trip.tripId}
            trip={trip}
            onAction={handleAction}
            isReceiver={isReceiver}
            onReceive={handleReceiveClick}
          />
        ))
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * 20 + 1} to {Math.min(page * 20, total)} of{' '}
            {total}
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

      {/* Dialogs */}
      <EntranceDialog
        open={entranceOpen}
        trip={selectedTrip}
        onClose={() => {
          setEntranceOpen(false);
          setSelectedTrip(null);
        }}
        onSubmit={handleEntranceSubmit}
        isPending={entranceMutation.isPending}
      />

      <StuffingDialog
        open={stuffingOpen}
        trip={selectedTrip}
        stuffingAction={stuffingAction}
        onClose={() => {
          setStuffingOpen(false);
          setSelectedTrip(null);
        }}
        onSubmit={handleStuffingSubmit}
        isPending={stuffingMutation.isPending}
      />

      <ExitDialog
        open={exitOpen}
        trip={selectedTrip}
        onClose={() => {
          setExitOpen(false);
          setSelectedTrip(null);
        }}
        onSubmit={handleExitSubmit}
        isPending={exitMutation.isPending}
      />

      <SimpleActionDialog
        open={simpleDialogOpen}
        trip={selectedTrip}
        actionLabel={simpleActionLabel}
        onClose={() => {
          setSimpleDialogOpen(false);
          setSelectedTrip(null);
        }}
        onConfirm={handleSimpleAction}
        isPending={simpleActionMutation.isPending}
      />

      <ReceiveDialog
        open={receiveOpen}
        doItem={selectedDO}
        tripId={selectedTripIdForReceive}
        onClose={() => {
          setReceiveOpen(false);
          setSelectedDO(null);
          setSelectedTripIdForReceive(null);
        }}
        onSubmit={handleReceiveSubmit}
        isPending={receiveMutation.isPending}
      />
    </div>
  );
}
