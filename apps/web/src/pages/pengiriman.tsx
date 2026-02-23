import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api';
import { Package, Truck, Clock, CheckCircle } from 'lucide-react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PengirimanItem {
  id: string;
  deliveryOrderId: string;
  doNumber: string;
  distributorName: string | null;
  plantName: string | null;
  volumeCbm: string | null;
  weightKg: string | null;
  category: string;
  status: string;
  vehiclePlate: string | null;
  updatedAt: string | null;
}

interface PengirimanResponse {
  stats: {
    pendingAllocations: number;
    confirmed: number;
    inTransit: number;
    completedToday: number;
  };
  data: PengirimanItem[];
  total: number;
  page: number;
  limit: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STAGES = [
  { key: 'allocation', label: 'Allocation' },
  { key: 'confirmation', label: 'Confirmation' },
  { key: 'delivery', label: 'In Delivery' },
  { key: 'completed', label: 'Completed' },
] as const;

type Stage = (typeof STAGES)[number]['key'];

const MODE_LABELS: Record<string, string> = {
  darat: 'Pengiriman Darat',
  laut: 'Pengiriman Laut',
  udara: 'Pengiriman Udara',
};

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-blue-100 text-blue-800',
  in_transit: 'bg-green-100 text-green-800',
  at_mdc: 'bg-green-100 text-green-800',
  stuffing_start: 'bg-green-100 text-green-800',
  stuffing_finish: 'bg-green-100 text-green-800',
  exit_mdc: 'bg-green-100 text-green-800',
  arrival_destination: 'bg-green-100 text-green-800',
  unloading_start: 'bg-green-100 text-green-800',
  unloading_finish: 'bg-green-100 text-green-800',
  entrance_mdc: 'bg-green-100 text-green-800',
  completed: 'bg-gray-100 text-gray-800',
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PengirimanPage({ mode }: { mode: 'darat' | 'laut' | 'udara' }) {
  const [stage, setStage] = useState<Stage>('allocation');
  const [page, setPage] = useState(1);

  // Udara: empty state
  if (mode === 'udara') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">{MODE_LABELS[mode]}</h1>
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Package className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium text-muted-foreground">
              Air freight tracking coming soon
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { data, isLoading } = useQuery({
    queryKey: ['pengiriman', { mode, stage, page }],
    queryFn: () =>
      api.get<PengirimanResponse>(
        `/pengiriman?mode=${mode}&stage=${stage}&page=${page}&limit=20`
      ),
  });

  const items = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));
  const stats = data?.stats || {
    pendingAllocations: 0,
    confirmed: 0,
    inTransit: 0,
    completedToday: 0,
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{MODE_LABELS[mode]}</h1>

      {/* Summary bar */}
      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-yellow-100 p-2">
              <Clock className="h-5 w-5 text-yellow-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Pending Allocations</p>
              <p className="text-2xl font-bold">{stats.pendingAllocations}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-blue-100 p-2">
              <Package className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Confirmed</p>
              <p className="text-2xl font-bold">{stats.confirmed}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-green-100 p-2">
              <Truck className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">In Transit</p>
              <p className="text-2xl font-bold">{stats.inTransit}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="rounded-full bg-gray-100 p-2">
              <CheckCircle className="h-5 w-5 text-gray-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Completed Today</p>
              <p className="text-2xl font-bold">{stats.completedToday}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pipeline tabs */}
      <div className="flex gap-2">
        {STAGES.map((s) => (
          <Button
            key={s.key}
            variant={stage === s.key ? 'default' : 'outline'}
            size="sm"
            onClick={() => {
              setStage(s.key);
              setPage(1);
            }}
          >
            {s.label}
          </Button>
        ))}
      </div>

      {/* Data table */}
      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead>DO Number</TableHead>
              <TableHead>Distributor</TableHead>
              <TableHead>Plant</TableHead>
              <TableHead>Volume (CBM)</TableHead>
              <TableHead>Weight (KG)</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Vehicle</TableHead>
              <TableHead>Updated At</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8">
                  Loading...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  No records found
                </TableCell>
              </TableRow>
            ) : (
              items.map((item, index) => (
                <TableRow key={item.id}>
                  <TableCell>{(page - 1) * 20 + index + 1}</TableCell>
                  <TableCell className="font-medium">{item.doNumber}</TableCell>
                  <TableCell>{item.distributorName || '-'}</TableCell>
                  <TableCell>{item.plantName || '-'}</TableCell>
                  <TableCell>{item.volumeCbm || '-'}</TableCell>
                  <TableCell>{item.weightKg || '-'}</TableCell>
                  <TableCell>
                    <Badge
                      className={statusColors[item.status] || 'bg-gray-100 text-gray-800'}
                      variant="secondary"
                    >
                      {item.status.replace(/_/g, ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell>{item.vehiclePlate || '-'}</TableCell>
                  <TableCell>
                    {item.updatedAt
                      ? new Date(item.updatedAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '-'}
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
