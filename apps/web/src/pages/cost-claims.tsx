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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DollarSign,
  Clock,
  CheckCircle,
  XCircle,
  Plus,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CostClaim {
  id: string;
  tripId: string;
  tripCode?: string;
  deliveryOrderId: string | null;
  vendorOrgId: string;
  claimType: string;
  amount: string;
  currency: string;
  description: string | null;
  documentKeys: string[];
  status: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  submittedBy: string;
  createdAt: string;
}

interface ClaimStats {
  pending: number;
  approved: number;
  rejected: number;
  totalAmount: string;
}

interface PaginatedResponse {
  data: CostClaim[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatIDR(amount: string | number) {
  return `IDR ${Number(amount).toLocaleString('id-ID')}`;
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'pending':
      return 'bg-yellow-100 text-yellow-800';
    case 'approved':
      return 'bg-green-100 text-green-800';
    case 'rejected':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

function getClaimTypeBadgeClass(claimType: string): string {
  switch (claimType) {
    case 'overnight':
      return 'bg-purple-100 text-purple-800';
    case 'toll':
      return 'bg-blue-100 text-blue-800';
    case 'other':
      return 'bg-gray-100 text-gray-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

// ---------------------------------------------------------------------------
// Submit Claim Dialog
// ---------------------------------------------------------------------------

function SubmitClaimDialog({
  open,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    tripId: string;
    claimType: string;
    amount: number;
    description: string;
  }) => void;
  isPending: boolean;
}) {
  const [tripId, setTripId] = useState('');
  const [claimType, setClaimType] = useState('overnight');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const handleClose = () => {
    setTripId('');
    setClaimType('overnight');
    setAmount('');
    setDescription('');
    onClose();
  };

  const handleSave = () => {
    if (!tripId || !amount) return;
    onSubmit({
      tripId,
      claimType,
      amount: Number(amount),
      description,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Submit New Claim</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Trip ID</Label>
            <Input
              value={tripId}
              onChange={(e) => setTripId(e.target.value)}
              placeholder="Enter trip ID"
            />
          </div>
          <div className="space-y-2">
            <Label>Claim Type</Label>
            <Select value={claimType} onValueChange={setClaimType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="overnight">Overnight</SelectItem>
                <SelectItem value="toll">Toll</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Amount (IDR)</Label>
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <textarea
              className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the claim..."
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={isPending || !tripId || !amount}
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
// Review Claim Dialog (Admin)
// ---------------------------------------------------------------------------

function ReviewClaimDialog({
  open,
  claim,
  onClose,
  onApprove,
  onReject,
  isApproving,
  isRejecting,
}: {
  open: boolean;
  claim: CostClaim | null;
  onClose: () => void;
  onApprove: (id: string, reviewNotes: string) => void;
  onReject: (id: string, reviewNotes: string) => void;
  isApproving: boolean;
  isRejecting: boolean;
}) {
  const { user } = useAuthStore();
  const [reviewNotes, setReviewNotes] = useState('');
  const isAdmin = user?.role === 'admin' || user?.role === 'sender_manager';

  const handleClose = () => {
    setReviewNotes('');
    onClose();
  };

  if (!claim) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Claim Details</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">Trip Code:</span>{' '}
              <span className="font-medium">{claim.tripCode || claim.tripId}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Status:</span>{' '}
              <Badge variant="secondary" className={getStatusBadgeClass(claim.status)}>
                {claim.status}
              </Badge>
            </div>
            <div>
              <span className="text-muted-foreground">Claim Type:</span>{' '}
              <Badge variant="secondary" className={getClaimTypeBadgeClass(claim.claimType)}>
                {claim.claimType}
              </Badge>
            </div>
            <div>
              <span className="text-muted-foreground">Amount:</span>{' '}
              <span className="font-medium">{formatIDR(claim.amount)}</span>
            </div>
            <div className="col-span-2">
              <span className="text-muted-foreground">Description:</span>{' '}
              <span className="font-medium">{claim.description || '-'}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Submitted:</span>{' '}
              <span className="font-medium">
                {new Date(claim.createdAt).toLocaleDateString()}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Submitted By:</span>{' '}
              <span className="font-medium">{claim.submittedBy}</span>
            </div>
          </div>

          {claim.documentKeys.length > 0 && (
            <div className="text-sm border-t pt-3">
              <span className="text-muted-foreground">Documents:</span>
              <ul className="mt-1 space-y-1">
                {claim.documentKeys.map((key, i) => (
                  <li key={i} className="text-sm truncate">
                    {key}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {claim.reviewedBy && (
            <div className="text-sm border-t pt-3">
              <span className="text-muted-foreground">Reviewed By:</span>{' '}
              <span className="font-medium">{claim.reviewedBy}</span>
              {claim.reviewedAt && (
                <span className="text-muted-foreground ml-2">
                  on {new Date(claim.reviewedAt).toLocaleDateString()}
                </span>
              )}
            </div>
          )}

          {claim.reviewNotes && (
            <div className="text-sm border-t pt-3">
              <span className="text-muted-foreground">Review Notes:</span>{' '}
              <span className="font-medium">{claim.reviewNotes}</span>
            </div>
          )}

          {/* Admin review actions for pending claims */}
          {isAdmin && claim.status === 'pending' && (
            <div className="border-t pt-4 space-y-3">
              <div className="space-y-2">
                <Label>Review Notes</Label>
                <textarea
                  className="flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Enter review notes..."
                />
              </div>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => onReject(claim.id, reviewNotes)}
                  disabled={isRejecting}
                >
                  {isRejecting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="mr-1 h-4 w-4" />
                  )}
                  Reject
                </Button>
                <Button
                  size="sm"
                  onClick={() => onApprove(claim.id, reviewNotes)}
                  disabled={isApproving}
                >
                  {isApproving ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle className="mr-1 h-4 w-4" />
                  )}
                  Approve
                </Button>
              </div>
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

export function CostClaimsPage() {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [viewClaim, setViewClaim] = useState<CostClaim | null>(null);
  const queryClient = useQueryClient();

  // Fetch claims list
  const { data, isLoading } = useQuery({
    queryKey: ['cost-claims', { status: statusFilter, claimType: typeFilter, page }],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (statusFilter !== 'all') {
        params.set('status', statusFilter);
      }
      if (typeFilter !== 'all') {
        params.set('claimType', typeFilter);
      }
      return api.get<PaginatedResponse>(`/cost-claims?${params.toString()}`);
    },
  });

  // Fetch stats
  const { data: stats } = useQuery({
    queryKey: ['cost-claims', 'stats'],
    queryFn: () => api.get<ClaimStats>('/cost-claims/stats'),
  });

  // Submit mutation
  const submitMutation = useMutation({
    mutationFn: (body: {
      tripId: string;
      claimType: string;
      amount: number;
      description: string;
    }) => api.post('/cost-claims', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cost-claims'] });
      setSubmitOpen(false);
    },
  });

  // Approve mutation
  const approveMutation = useMutation({
    mutationFn: ({ id, reviewNotes }: { id: string; reviewNotes: string }) =>
      api.patch(`/cost-claims/${id}/approve`, { reviewNotes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cost-claims'] });
      setViewClaim(null);
    },
  });

  // Reject mutation
  const rejectMutation = useMutation({
    mutationFn: ({ id, reviewNotes }: { id: string; reviewNotes: string }) =>
      api.patch(`/cost-claims/${id}/reject`, { reviewNotes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cost-claims'] });
      setViewClaim(null);
    },
  });

  const items = data?.data || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Cost Claims</h1>
        <Button onClick={() => setSubmitOpen(true)}>
          <Plus className="mr-1 h-4 w-4" />
          Submit Claim
        </Button>
      </div>

      {/* Summary Cards */}
      {stats && (
        <div className="grid grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-yellow-100 p-2">
                <Clock className="h-5 w-5 text-yellow-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Pending</p>
                <p className="text-2xl font-bold text-yellow-600">{stats.pending}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-green-100 p-2">
                <CheckCircle className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Approved</p>
                <p className="text-2xl font-bold text-green-600">{stats.approved}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-red-100 p-2">
                <XCircle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Rejected</p>
                <p className="text-2xl font-bold text-red-600">{stats.rejected}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 flex items-center gap-3">
              <div className="rounded-full bg-blue-100 p-2">
                <DollarSign className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Amount</p>
                <p className="text-xl font-bold text-blue-600">
                  {formatIDR(stats.totalAmount)}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex gap-4">
        <div className="w-48">
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="w-48">
          <Select
            value={typeFilter}
            onValueChange={(val) => {
              setTypeFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Claim Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="overnight">Overnight</SelectItem>
              <SelectItem value="toll">Toll</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Claim Cards */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <span className="ml-2 text-muted-foreground">Loading...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-12">
          <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">No claims found</p>
        </div>
      ) : (
        items.map((claim) => (
          <Card key={claim.id} className="mb-4">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-medium">
                  {claim.tripCode || claim.tripId}
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="secondary"
                    className={getClaimTypeBadgeClass(claim.claimType)}
                  >
                    {claim.claimType}
                  </Badge>
                  <Badge
                    variant="secondary"
                    className={getStatusBadgeClass(claim.status)}
                  >
                    {claim.status}
                  </Badge>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground mt-1">
                <span className="font-medium text-foreground">
                  {formatIDR(claim.amount)}
                </span>
                <span>
                  {claim.description
                    ? claim.description.length > 60
                      ? `${claim.description.slice(0, 60)}...`
                      : claim.description
                    : '-'}
                </span>
                <span>
                  Submitted: {new Date(claim.createdAt).toLocaleDateString()}
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewClaim(claim)}
              >
                <Eye className="mr-1 h-4 w-4" />
                View Details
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
      <SubmitClaimDialog
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onSubmit={(data) => submitMutation.mutate(data)}
        isPending={submitMutation.isPending}
      />

      <ReviewClaimDialog
        open={!!viewClaim}
        claim={viewClaim}
        onClose={() => setViewClaim(null)}
        onApprove={(id, notes) => approveMutation.mutate({ id, reviewNotes: notes })}
        onReject={(id, notes) => rejectMutation.mutate({ id, reviewNotes: notes })}
        isApproving={approveMutation.isPending}
        isRejecting={rejectMutation.isPending}
      />
    </div>
  );
}
