import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Radio, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

interface BroadcastOrder {
  id: string;
  broadcastCode: string;
  consignmentPlanId: string;
  vehicleTypeCode: string;
  vehicleTypeName: string;
  category: string;
  weightKg: string;
  volumeCbm: string;
  deliveryDate: string;
  status: string;
  round: number;
  expiresAt: string;
  claimedByOrgId: string | null;
  claimedAt: string | null;
  detailsDeadline: string | null;
  plantName: string;
  plantCode: string;
  distributorName: string;
  distributorCode: string;
  claimedByOrgName: string | null;
}

interface PaginatedResponse {
  data: BroadcastOrder[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const statusColors: Record<string, string> = {
  open: 'bg-blue-100 text-blue-800',
  claimed: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-green-100 text-green-800',
  expired: 'bg-gray-100 text-gray-800',
};

export function BroadcastOrdersPage() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [deliveryDateFilter, setDeliveryDateFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<BroadcastOrder | null>(null);
  const [claimDialogOpen, setClaimDialogOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [reassignDialogOpen, setReassignDialogOpen] = useState(false);
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [pickupTime, setPickupTime] = useState('');
  const [etaMdc, setEtaMdc] = useState('');
  const [closingDate, setClosingDate] = useState('');
  const [etdVessel, setEtdVessel] = useState('');
  const [now, setNow] = useState(new Date());

  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  function formatTimeLeft(deadline: string | null): string {
    if (!deadline) return '-';
    const diff = new Date(deadline).getTime() - now.getTime();
    if (diff <= 0) return 'Expired';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  }

  function resetConfirmForm() {
    setVehiclePlate('');
    setPickupDate('');
    setPickupTime('');
    setEtaMdc('');
    setClosingDate('');
    setEtdVessel('');
  }

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['broadcast-orders', page, statusFilter, deliveryDateFilter],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      if (deliveryDateFilter) params.set('deliveryDate', deliveryDateFilter);
      return api.get<PaginatedResponse>(`/broadcast-orders?${params}`);
    },
    refetchInterval: 30000,
  });

  const claimMutation = useMutation({
    mutationFn: (id: string) => api.post(`/broadcast-orders/${id}/claim`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['broadcast-orders'] });
      setClaimDialogOpen(false);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (data: { id: string; body: Record<string, string> }) =>
      api.post(`/broadcast-orders/${data.id}/confirm`, data.body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['broadcast-orders'] });
      setConfirmDialogOpen(false);
      resetConfirmForm();
    },
  });

  const reassignMutation = useMutation({
    mutationFn: (id: string) => api.post(`/broadcast-orders/${id}/reassign`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['broadcast-orders'] });
      setReassignDialogOpen(false);
    },
  });

  const orders = data?.data || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Radio className="h-6 w-6" />
          <h1 className="text-2xl font-bold">Broadcast Orders</h1>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">Status:</Label>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v === 'all' ? '' : v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="claimed">Claimed</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">Delivery Date:</Label>
          <Input
            type="date"
            value={deliveryDateFilter}
            onChange={(e) => {
              setDeliveryDateFilter(e.target.value);
              setPage(1);
            }}
            className="w-44"
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Table */}
      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Vehicle</TableHead>
              <TableHead>Route</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Vendor</TableHead>
              <TableHead>Round</TableHead>
              <TableHead>Time Left</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8">
                  Loading...
                </TableCell>
              </TableRow>
            ) : orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  No broadcast orders found
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="font-medium">{order.broadcastCode}</TableCell>
                  <TableCell>{order.vehicleTypeName}</TableCell>
                  <TableCell>
                    {order.plantName} &rarr; {order.distributorName}
                  </TableCell>
                  <TableCell>{order.deliveryDate}</TableCell>
                  <TableCell>
                    <Badge
                      className={statusColors[order.status] || ''}
                      variant="secondary"
                    >
                      {order.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{order.claimedByOrgName || '-'}</TableCell>
                  <TableCell>{order.round}</TableCell>
                  <TableCell>
                    {order.status === 'open'
                      ? formatTimeLeft(order.expiresAt)
                      : order.status === 'claimed'
                        ? formatTimeLeft(order.detailsDeadline)
                        : '-'}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {user?.role === 'transporter_manager' && order.status === 'open' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedOrder(order);
                            setClaimDialogOpen(true);
                          }}
                        >
                          Claim
                        </Button>
                      )}
                      {user?.role === 'transporter_manager' &&
                        order.status === 'claimed' &&
                        order.claimedByOrgId === user.organizationId && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedOrder(order);
                              setConfirmDialogOpen(true);
                            }}
                          >
                            Fill Details
                          </Button>
                        )}
                      {user?.role &&
                        ['admin', 'sender_manager', 'sender_assistant'].includes(user.role) &&
                        order.status === 'claimed' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedOrder(order);
                              setReassignDialogOpen(true);
                            }}
                          >
                            Reassign
                          </Button>
                        )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * 20 + 1} to {Math.min(page * 20, total)} of {total} results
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

      {/* Claim Dialog */}
      <Dialog open={claimDialogOpen} onOpenChange={setClaimDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Claim Broadcast Order</DialogTitle>
            <DialogDescription>
              Claim broadcast order {selectedOrder?.broadcastCode}? You will have 1 hour to
              fill in vehicle details.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClaimDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => selectedOrder && claimMutation.mutate(selectedOrder.id)}
              disabled={claimMutation.isPending}
            >
              {claimMutation.isPending ? 'Claiming...' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm (Fill Details) Dialog */}
      <Dialog
        open={confirmDialogOpen}
        onOpenChange={(open) => {
          setConfirmDialogOpen(open);
          if (!open) resetConfirmForm();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Fill Vehicle Details</DialogTitle>
            <DialogDescription>
              Provide vehicle details for broadcast order {selectedOrder?.broadcastCode}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Vehicle Plate</Label>
              <Input
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder="e.g. B 1234 XYZ"
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Pickup Date</Label>
              <Input
                type="date"
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Pickup Time</Label>
              <Input
                type="time"
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>ETA at MDC (optional)</Label>
              <Input
                type="datetime-local"
                value={etaMdc}
                onChange={(e) => setEtaMdc(e.target.value)}
              />
            </div>
            {selectedOrder?.category === 'GT_SEA' && (
              <>
                <div className="space-y-2">
                  <Label>Closing Date (optional)</Label>
                  <Input
                    type="date"
                    value={closingDate}
                    onChange={(e) => setClosingDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>ETD Vessel (optional)</Label>
                  <Input
                    type="date"
                    value={etdVessel}
                    onChange={(e) => setEtdVessel(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmDialogOpen(false);
                resetConfirmForm();
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!selectedOrder || !vehiclePlate || !pickupDate || !pickupTime) return;
                const body: Record<string, string> = {
                  vehiclePlate,
                  pickupDate,
                  pickupTime,
                };
                if (etaMdc) body.etaMdc = etaMdc;
                if (closingDate) body.closingDate = closingDate;
                if (etdVessel) body.etdVessel = etdVessel;
                confirmMutation.mutate({ id: selectedOrder.id, body });
              }}
              disabled={confirmMutation.isPending || !vehiclePlate || !pickupDate || !pickupTime}
            >
              {confirmMutation.isPending ? 'Submitting...' : 'Submit'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reassign Dialog */}
      <Dialog open={reassignDialogOpen} onOpenChange={setReassignDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reassign Broadcast Order</DialogTitle>
            <DialogDescription>
              Reassign {selectedOrder?.broadcastCode}? This will unclaim the order and
              rebroadcast it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReassignDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => selectedOrder && reassignMutation.mutate(selectedOrder.id)}
              disabled={reassignMutation.isPending}
            >
              {reassignMutation.isPending ? 'Reassigning...' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
