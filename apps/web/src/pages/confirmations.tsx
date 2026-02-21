import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

interface ConfirmationItem {
  allocationId: string;
  allocationStatus: string;
  allocationDate: string;
  allocationBatch: string;
  doNumber: string;
  doId: string;
  category: string;
  incoterms: string | null;
  volumeCbm: string | null;
  weightKg: string | null;
  pieceCount: number | null;
  shipToParty: string | null;
  plantName: string | null;
  plantCode: string | null;
  distributorName: string | null;
  distributorCode: string | null;
  transporterOrgId: string;
  confirmationId: string | null;
  confirmationStatus: string | null;
  vehiclePlate: string | null;
  pickupDate: string | null;
  pickupTime: string | null;
  etaMdc: string | null;
  exception: boolean | null;
  closingDate: string | null;
  etdVessel: string | null;
}

interface PaginatedResponse {
  data: ConfirmationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface StatsResponse {
  pending: number;
  confirmed: number;
  not_confirmed: number;
  expired: number;
}

const categories = ['GT_LAND', 'GT_SEA', 'MT', 'STO'] as const;

const confirmFormSchema = z.object({
  vehiclePlate: z.string().min(4, 'Vehicle plate is required'),
  pickupDate: z.string().min(1, 'Pickup date is required'),
  pickupTime: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format'),
  etaMdc: z.string().optional(),
  exception: z.boolean(),
  closingDate: z.string().optional(),
  etdVessel: z.string().optional(),
});

type ConfirmFormValues = z.infer<typeof confirmFormSchema>;

function ConfirmationCard({ item, onConfirm, onReject }: {
  item: ConfirmationItem;
  onConfirm: (allocationId: string, data: ConfirmFormValues) => void;
  onReject: (allocationId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [action, setAction] = useState<'confirm' | 'reject' | null>(null);
  const isSeaFreight = item.category === 'GT_SEA';
  const isPending = item.allocationStatus === 'pending';

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ConfirmFormValues>({
    resolver: zodResolver(confirmFormSchema),
    defaultValues: {
      vehiclePlate: item.vehiclePlate || '',
      pickupDate: item.pickupDate || '',
      pickupTime: item.pickupTime || '',
      etaMdc: item.etaMdc ? new Date(item.etaMdc).toISOString().slice(0, 16) : '',
      exception: item.exception ?? false,
      closingDate: item.closingDate || '',
      etdVessel: item.etdVessel || '',
    },
  });

  const handleConfirmClick = () => {
    setAction('confirm');
    setExpanded(true);
  };

  const handleRejectClick = () => {
    setAction('reject');
    onReject(item.allocationId);
  };

  const onSubmit = (data: ConfirmFormValues) => {
    onConfirm(item.allocationId, data);
    setExpanded(false);
    setAction(null);
  };

  const handleCancel = () => {
    setExpanded(false);
    setAction(null);
    reset();
  };

  return (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium">
            DO: {item.doNumber}
          </CardTitle>
          <Badge
            variant="secondary"
            className={
              item.allocationStatus === 'confirmed'
                ? 'bg-green-100 text-green-800'
                : item.allocationStatus === 'not_confirmed'
                ? 'bg-red-100 text-red-800'
                : item.allocationStatus === 'expired'
                ? 'bg-gray-100 text-gray-800'
                : 'bg-yellow-100 text-yellow-800'
            }
          >
            {item.allocationStatus.replace('_', ' ')}
          </Badge>
        </div>
        <div className="flex gap-6 text-sm text-muted-foreground mt-1">
          <span>Distributor: {item.distributorName || item.distributorCode}</span>
          <span>Incoterms: {item.incoterms || '-'}</span>
          <span>Volume: {item.volumeCbm || '-'} CBM</span>
        </div>
      </CardHeader>
      <CardContent>
        {isPending && !expanded && (
          <div className="flex gap-2">
            <Button size="sm" onClick={handleConfirmClick}>
              <Check className="mr-1 h-4 w-4" />
              Confirm
            </Button>
            <Button size="sm" variant="destructive" onClick={handleRejectClick}>
              <X className="mr-1 h-4 w-4" />
              Not Confirm
            </Button>
          </div>
        )}

        {expanded && action === 'confirm' && (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Vehicle Plate</Label>
                <Input {...register('vehiclePlate')} placeholder="B 1234 XYZ" />
                {errors.vehiclePlate && (
                  <p className="text-sm text-red-500">{errors.vehiclePlate.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Pickup Date</Label>
                <Input type="date" {...register('pickupDate')} />
                {errors.pickupDate && (
                  <p className="text-sm text-red-500">{errors.pickupDate.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Pickup Time</Label>
                <Input type="time" {...register('pickupTime')} />
                {errors.pickupTime && (
                  <p className="text-sm text-red-500">{errors.pickupTime.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label>ETA MDC</Label>
                <Input type="datetime-local" {...register('etaMdc')} />
              </div>
              <div className="space-y-2">
                <Label>Exception</Label>
                <div className="flex items-center gap-4 mt-1">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      value="true"
                      {...register('exception', { setValueAs: (v: string) => v === 'true' })}
                    />
                    Ya
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      value="false"
                      defaultChecked
                      {...register('exception', { setValueAs: (v: string) => v === 'true' })}
                    />
                    Tidak
                  </label>
                </div>
              </div>
            </div>

            {isSeaFreight && (
              <div className="grid grid-cols-2 gap-4 border-t pt-4">
                <div className="space-y-2">
                  <Label>Closing Date</Label>
                  <Input type="date" {...register('closingDate')} />
                </div>
                <div className="space-y-2">
                  <Label>ETD Vessel</Label>
                  <Input type="date" {...register('etdVessel')} />
                </div>
              </div>
            )}

            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={handleCancel}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        )}

        {/* Show existing confirmation details */}
        {item.confirmationStatus === 'confirmed' && (
          <div className="grid grid-cols-3 gap-4 text-sm mt-2">
            <div>
              <span className="text-muted-foreground">Vehicle:</span>{' '}
              {item.vehiclePlate || '-'}
            </div>
            <div>
              <span className="text-muted-foreground">Pickup:</span>{' '}
              {item.pickupDate} {item.pickupTime}
            </div>
            <div>
              <span className="text-muted-foreground">ETA MDC:</span>{' '}
              {item.etaMdc ? new Date(item.etaMdc).toLocaleString() : '-'}
            </div>
            {isSeaFreight && (
              <>
                <div>
                  <span className="text-muted-foreground">Closing Date:</span>{' '}
                  {item.closingDate || '-'}
                </div>
                <div>
                  <span className="text-muted-foreground">ETD Vessel:</span>{' '}
                  {item.etdVessel || '-'}
                </div>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ConfirmationsPage() {
  const [category, setCategory] = useState<string>('GT_LAND');
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['confirmations', { category, page }],
    queryFn: () =>
      api.get<PaginatedResponse>(
        `/confirmations?category=${category}&page=${page}&limit=20`
      ),
  });

  const { data: stats } = useQuery({
    queryKey: ['confirmations', 'stats'],
    queryFn: () => api.get<StatsResponse>('/confirmations/stats'),
  });

  const confirmMutation = useMutation({
    mutationFn: (payload: {
      allocationId: string;
      status: 'confirmed' | 'not_confirmed';
      vehiclePlate?: string;
      pickupDate?: string;
      pickupTime?: string;
      etaMdc?: string;
      exception?: boolean;
      closingDate?: string;
      etdVessel?: string;
    }) => api.post('/confirmations', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['confirmations'] });
    },
  });

  const handleConfirm = (allocationId: string, formData: ConfirmFormValues) => {
    confirmMutation.mutate({
      allocationId,
      status: 'confirmed',
      vehiclePlate: formData.vehiclePlate,
      pickupDate: formData.pickupDate,
      pickupTime: formData.pickupTime,
      etaMdc: formData.etaMdc || undefined,
      exception: formData.exception,
      closingDate: formData.closingDate || undefined,
      etdVessel: formData.etdVessel || undefined,
    });
  };

  const handleReject = (allocationId: string) => {
    confirmMutation.mutate({
      allocationId,
      status: 'not_confirmed',
    });
  };

  const items = data?.data || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Order Confirmation</h1>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Pending</p>
              <p className="text-2xl font-bold text-yellow-600">{stats.pending}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Confirmed</p>
              <p className="text-2xl font-bold text-green-600">{stats.confirmed}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Not Confirmed</p>
              <p className="text-2xl font-bold text-red-600">{stats.not_confirmed}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">Expired</p>
              <p className="text-2xl font-bold text-gray-600">{stats.expired}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Category toggle */}
      <div className="flex gap-2">
        {categories.map((cat) => (
          <Button
            key={cat}
            variant={category === cat ? 'default' : 'outline'}
            size="sm"
            onClick={() => { setCategory(cat); setPage(1); }}
          >
            {cat.replace('_', ' ')}
          </Button>
        ))}
      </div>

      {/* DO Cards */}
      {isLoading ? (
        <p className="text-center py-8 text-muted-foreground">Loading...</p>
      ) : items.length === 0 ? (
        <p className="text-center py-8 text-muted-foreground">
          No orders found for {category.replace('_', ' ')}
        </p>
      ) : (
        items.map((item) => (
          <ConfirmationCard
            key={item.allocationId}
            item={item}
            onConfirm={handleConfirm}
            onReject={handleReject}
          />
        ))
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * 20 + 1} to {Math.min(page * 20, total)} of {total}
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
            <span className="text-sm">Page {page} of {totalPages}</span>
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
