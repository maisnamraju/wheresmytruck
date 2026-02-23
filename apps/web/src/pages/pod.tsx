import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  FileText,
  Upload,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  Plus,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PodDocument {
  id: string;
  deliveryOrderId: string;
  doNumber?: string;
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
}

interface PodStats {
  submitted: number;
  verified: number;
  rejected: number;
}

interface PaginatedResponse {
  data: PodDocument[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const statusTabs = [
  { key: 'all', label: 'All' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'verified', label: 'Verified' },
  { key: 'rejected', label: 'Rejected' },
] as const;

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'submitted':
      return 'bg-blue-100 text-blue-800';
    case 'verified':
      return 'bg-green-100 text-green-800';
    case 'rejected':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

function getStatusIcon(status: string) {
  switch (status) {
    case 'submitted':
      return <Clock className="h-3.5 w-3.5" />;
    case 'verified':
      return <CheckCircle className="h-3.5 w-3.5" />;
    case 'rejected':
      return <XCircle className="h-3.5 w-3.5" />;
    default:
      return <FileText className="h-3.5 w-3.5" />;
  }
}

function getTabCount(stats: PodStats | undefined, key: string): number {
  if (!stats) return 0;
  switch (key) {
    case 'submitted':
      return stats.submitted;
    case 'verified':
      return stats.verified;
    case 'rejected':
      return stats.rejected;
    case 'all':
      return stats.submitted + stats.verified + stats.rejected;
    default:
      return 0;
  }
}

// ---------------------------------------------------------------------------
// Submit POD Dialog
// ---------------------------------------------------------------------------

function SubmitPodDialog({
  open,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    deliveryOrderId: string;
    doNumber: string;
    distributorName: string;
    vehiclePlate: string;
    documentKey: string;
  }) => void;
  isPending: boolean;
}) {
  const [deliveryOrderId, setDeliveryOrderId] = useState('');
  const [doNumber, setDoNumber] = useState('');
  const [distributorName, setDistributorName] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [documentKey, setDocumentKey] = useState('');

  const handleClose = () => {
    setDeliveryOrderId('');
    setDoNumber('');
    setDistributorName('');
    setVehiclePlate('');
    setDocumentKey('');
    onClose();
  };

  const handleSave = () => {
    if (!deliveryOrderId || !doNumber || !vehiclePlate || !documentKey) return;
    onSubmit({ deliveryOrderId, doNumber, distributorName, vehiclePlate, documentKey });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Submit New POD</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Delivery Order ID</Label>
            <Input
              value={deliveryOrderId}
              onChange={(e) => setDeliveryOrderId(e.target.value)}
              placeholder="Delivery order UUID"
            />
          </div>
          <div className="space-y-2">
            <Label>DO Number</Label>
            <Input
              value={doNumber}
              onChange={(e) => setDoNumber(e.target.value)}
              placeholder="Enter DO number"
            />
          </div>
          <div className="space-y-2">
            <Label>Distributor Name</Label>
            <Input
              value={distributorName}
              onChange={(e) => setDistributorName(e.target.value)}
              placeholder="Enter distributor name"
            />
          </div>
          <div className="space-y-2">
            <Label>Vehicle Plate</Label>
            <Input
              value={vehiclePlate}
              onChange={(e) => setVehiclePlate(e.target.value)}
              placeholder="B 1234 XYZ"
            />
          </div>
          <div className="space-y-2">
            <Label>Document Key</Label>
            <Input
              value={documentKey}
              onChange={(e) => setDocumentKey(e.target.value)}
              placeholder="S3 key from upload"
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={isPending || !deliveryOrderId || !doNumber || !vehiclePlate || !documentKey}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// View Document Dialog
// ---------------------------------------------------------------------------

function ViewDocumentDialog({
  open,
  pod,
  onClose,
  onVerify,
  onReject,
  isVerifying,
  isRejecting,
}: {
  open: boolean;
  pod: PodDocument | null;
  onClose: () => void;
  onVerify: (id: string) => void;
  onReject: (id: string, reason: string) => void;
  isVerifying: boolean;
  isRejecting: boolean;
}) {
  const { user } = useAuthStore();
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const isAdmin = user?.role === 'admin' || user?.role === 'sender_manager' || user?.role === 'sender_assistant' || user?.role === 'receiver_manager';

  const handleClose = () => {
    setRejectionReason('');
    setShowRejectInput(false);
    onClose();
  };

  const handleReject = () => {
    if (!pod || !rejectionReason) return;
    onReject(pod.id, rejectionReason);
  };

  if (!pod) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>POD Document Details</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">DO Number:</span>{' '}
              <span className="font-medium">{pod.doNumber || '-'}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Status:</span>{' '}
              <Badge variant="secondary" className={getStatusBadgeClass(pod.status)}>
                {pod.status}
              </Badge>
            </div>
            <div>
              <span className="text-muted-foreground">Distributor:</span>{' '}
              <span className="font-medium">{pod.distributorName || '-'}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Vehicle:</span>{' '}
              <span className="font-medium">{pod.vehiclePlate}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Submitted:</span>{' '}
              <span className="font-medium">
                {new Date(pod.createdAt).toLocaleDateString()}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Document Key:</span>{' '}
              <span className="font-medium truncate block">{pod.documentKey}</span>
            </div>
          </div>

          {pod.verifiedBy && (
            <div className="text-sm border-t pt-3">
              <span className="text-muted-foreground">Verified By:</span>{' '}
              <span className="font-medium">{pod.verifiedBy}</span>
              {pod.verifiedAt && (
                <span className="text-muted-foreground ml-2">
                  on {new Date(pod.verifiedAt).toLocaleDateString()}
                </span>
              )}
            </div>
          )}

          {pod.rejectionReason && (
            <div className="text-sm border-t pt-3">
              <span className="text-muted-foreground">Rejection Reason:</span>{' '}
              <span className="font-medium text-red-700">{pod.rejectionReason}</span>
            </div>
          )}

          {pod.documentUrl && (
            <div className="border-t pt-3">
              <a
                href={pod.documentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-blue-600 hover:underline flex items-center gap-1"
              >
                <Eye className="h-4 w-4" />
                Open Document
              </a>
            </div>
          )}

          {/* Admin actions for submitted PODs */}
          {isAdmin && pod.status === 'submitted' && (
            <div className="border-t pt-4 space-y-3">
              {showRejectInput ? (
                <div className="space-y-2">
                  <Label>Rejection Reason</Label>
                  <Input
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Enter reason for rejection"
                  />
                  <div className="flex gap-2 justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowRejectInput(false);
                        setRejectionReason('');
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={handleReject}
                      disabled={isRejecting || !rejectionReason}
                    >
                      {isRejecting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Confirm Reject
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 justify-end">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setShowRejectInput(true)}
                  >
                    <XCircle className="mr-1 h-4 w-4" />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => onVerify(pod.id)}
                    disabled={isVerifying}
                  >
                    {isVerifying ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle className="mr-1 h-4 w-4" />
                    )}
                    Verify
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export function PodPage() {
  const [activeTab, setActiveTab] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [viewPod, setViewPod] = useState<PodDocument | null>(null);
  const queryClient = useQueryClient();

  // Fetch POD list
  const { data, isLoading } = useQuery({
    queryKey: ['pod', { status: activeTab, page }],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (activeTab !== 'all') {
        params.set('status', activeTab);
      }
      return api.get<PaginatedResponse>(`/pod?${params.toString()}`);
    },
  });

  // Fetch stats
  const { data: stats } = useQuery({
    queryKey: ['pod', 'stats'],
    queryFn: () => api.get<PodStats>('/pod/stats'),
  });

  // Submit mutation
  const submitMutation = useMutation({
    mutationFn: (body: {
      deliveryOrderId: string;
      doNumber: string;
      distributorName: string;
      vehiclePlate: string;
      documentKey: string;
    }) => api.post('/pod', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pod'] });
      setSubmitOpen(false);
    },
  });

  // Verify mutation
  const verifyMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/pod/${id}/verify`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pod'] });
      setViewPod(null);
    },
  });

  // Reject mutation
  const rejectMutation = useMutation({
    mutationFn: ({ id, rejectionReason }: { id: string; rejectionReason: string }) =>
      api.patch(`/pod/${id}/reject`, { rejectionReason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pod'] });
      setViewPod(null);
    },
  });

  const items = data?.data || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Proof of Delivery</h1>
        <Button onClick={() => setSubmitOpen(true)}>
          <Plus className="mr-1 h-4 w-4" />
          Submit New POD
        </Button>
      </div>

      {/* Status Tabs */}
      <div className="flex gap-2">
        {statusTabs.map((tab) => (
          <Button
            key={tab.key}
            variant={activeTab === tab.key ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setActiveTab(tab.key);
              setPage(1);
            }}
          >
            {tab.label}
            <span className="ml-1.5 rounded-full bg-white/20 px-1.5 py-0.5 text-xs">
              {getTabCount(stats, tab.key)}
            </span>
          </Button>
        ))}
      </div>

      {/* POD Cards */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">Loading...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-12">
          <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No POD documents found</p>
        </div>
      ) : (
        items.map((pod) => (
          <Card key={pod.id} className="mb-4">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-medium">
                  DO: {pod.doNumber || pod.deliveryOrderId}
                </CardTitle>
                <Badge
                  variant="secondary"
                  className={getStatusBadgeClass(pod.status)}
                >
                  <span className="mr-1">{getStatusIcon(pod.status)}</span>
                  {pod.status}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground mt-1">
                <span>Distributor: {pod.distributorName || '-'}</span>
                <span>Vehicle: {pod.vehiclePlate}</span>
                <span>
                  Submitted: {new Date(pod.createdAt).toLocaleDateString()}
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewPod(pod)}
              >
                <Eye className="mr-1 h-4 w-4" />
                View Doc
              </Button>
            </CardContent>
          </Card>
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
              <ChevronLeft className="mr-1 h-4 w-4" />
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
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Dialogs */}
      <SubmitPodDialog
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onSubmit={(data) => submitMutation.mutate(data)}
        isPending={submitMutation.isPending}
      />

      <ViewDocumentDialog
        open={!!viewPod}
        pod={viewPod}
        onClose={() => setViewPod(null)}
        onVerify={(id) => verifyMutation.mutate(id)}
        onReject={(id, reason) => rejectMutation.mutate({ id, rejectionReason: reason })}
        isVerifying={verifyMutation.isPending}
        isRejecting={rejectMutation.isPending}
      />
    </div>
  );
}
