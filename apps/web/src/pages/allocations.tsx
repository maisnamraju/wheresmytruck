import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Upload, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';

interface Allocation {
  id: string;
  deliveryOrderId: string;
  transporterOrgId: string;
  allocationDate: string;
  allocationBatch: string;
  status: string;
  createdAt: string;
  doNumber: string;
  category: string;
  volumeCbm: string | null;
  weightKg: string | null;
  pieceCount: number | null;
  plantName: string | null;
  plantCode: string | null;
  distributorName: string | null;
  distributorCode: string | null;
  transporterName: string | null;
  transporterCode: string | null;
}

interface PaginatedResponse {
  data: Allocation[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface ImportResult {
  message: string;
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-green-100 text-green-800',
  not_confirmed: 'bg-red-100 text-red-800',
  expired: 'bg-gray-100 text-gray-800',
};

export function AllocationsPage() {
  const [page, setPage] = useState(1);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importBatch, setImportBatch] = useState('morning');
  const [importDate, setImportDate] = useState(new Date().toISOString().split('T')[0]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const queryParams = new URLSearchParams();
  queryParams.set('page', page.toString());
  queryParams.set('limit', '20');
  if (dateFrom) queryParams.set('dateFrom', dateFrom);
  if (dateTo) queryParams.set('dateTo', dateTo);
  if (statusFilter) queryParams.set('status', statusFilter);
  if (vendorFilter) queryParams.set('transporterOrgId', vendorFilter);

  const { data, isLoading } = useQuery({
    queryKey: ['allocations', { page, dateFrom, dateTo, statusFilter, vendorFilter }],
    queryFn: () => api.get<PaginatedResponse>(`/allocations?${queryParams.toString()}`),
  });

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('batch', importBatch);
      formData.append('date', importDate);
      return api.uploadFile<ImportResult>('/allocations/import', formData);
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['allocations'] });
      setImportDialogOpen(false);
      alert(`Import complete: ${result.created} created, ${result.updated} updated${result.errors.length > 0 ? `, ${result.errors.length} errors` : ''}`);
    },
    onError: (error: Error) => {
      alert(`Import failed: ${error.message}`);
    },
  });

  const handleImport = () => {
    const file = fileInputRef.current?.files?.[0];
    if (!file) return;
    importMutation.mutate(file);
  };

  const handleExport = () => {
    const exportParams = new URLSearchParams();
    if (dateFrom) exportParams.set('dateFrom', dateFrom);
    if (dateTo) exportParams.set('dateTo', dateTo);
    if (statusFilter) exportParams.set('status', statusFilter);
    if (vendorFilter) exportParams.set('transporterOrgId', vendorFilter);

    const url = api.getDownloadUrl(`/allocations/export/csv?${exportParams.toString()}`);
    window.open(url, '_blank');
  };

  const allocations = data?.data || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;
  const isFFI = user?.role === 'admin' || user?.role === 'sender_manager' || user?.role === 'sender_assistant';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Allocation</h1>
        <div className="flex items-center gap-2">
          {isFFI && (
            <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Upload className="mr-2 h-4 w-4" />
                  Import CSV
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Import Allocations</DialogTitle>
                  <DialogDescription>
                    Upload a CSV file to import delivery orders and allocations.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>CSV File</Label>
                    <Input ref={fileInputRef} type="file" accept=".csv" />
                  </div>
                  <div className="space-y-2">
                    <Label>Batch</Label>
                    <Select value={importBatch} onValueChange={setImportBatch}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="morning">Morning (10:00)</SelectItem>
                        <SelectItem value="evening">Evening (18:00)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Allocation Date</Label>
                    <Input
                      type="date"
                      value={importDate}
                      onChange={(e) => setImportDate(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setImportDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleImport} disabled={importMutation.isPending}>
                    {importMutation.isPending ? 'Importing...' : 'Import'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            CSV OS
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">Date:</Label>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
            className="w-40"
          />
          <span className="text-sm text-muted-foreground">-</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
            className="w-40"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">Status:</Label>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v === 'all' ? '' : v); setPage(1); }}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="not_confirmed">Not Confirmed</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead>DO Number</TableHead>
              <TableHead>Plant</TableHead>
              <TableHead>Distributor</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Volume (CBM)</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8">
                  Loading...
                </TableCell>
              </TableRow>
            ) : allocations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  No allocations found
                </TableCell>
              </TableRow>
            ) : (
              allocations.map((alloc, index) => (
                <TableRow key={alloc.id}>
                  <TableCell>{(page - 1) * 20 + index + 1}</TableCell>
                  <TableCell className="font-medium">{alloc.doNumber}</TableCell>
                  <TableCell>{alloc.plantName || alloc.plantCode}</TableCell>
                  <TableCell>{alloc.distributorName || alloc.distributorCode}</TableCell>
                  <TableCell>{alloc.category}</TableCell>
                  <TableCell>{alloc.volumeCbm || '-'}</TableCell>
                  <TableCell>{alloc.allocationDate}</TableCell>
                  <TableCell>
                    <Badge className={statusColors[alloc.status] || ''} variant="secondary">
                      {alloc.status.replace('_', ' ')}
                    </Badge>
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
    </div>
  );
}
