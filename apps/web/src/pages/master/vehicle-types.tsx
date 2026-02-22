import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api } from '@/lib/api';

interface VehicleType {
  id: string;
  code: string;
  name: string;
  capacityKg: number;
  capacityCbm: string | null;
  lengthM: string | null;
  widthM: string | null;
  heightM: string | null;
  costPerTripIdr: number | null;
  axles: number | null;
  wheels: number | null;
  suitableFor: string[];
  isActive: boolean;
  createdAt: string;
}

interface PaginatedResponse {
  data: VehicleType[];
  total: number;
  page: number;
  limit: number;
}

const suitableForOptions = [
  { value: 'GT_LAND', label: 'GT Land' },
  { value: 'GT_SEA', label: 'GT Sea' },
  { value: 'MT', label: 'MT' },
  { value: 'STO', label: 'STO' },
];

const formatIDR = (value: number | null) => {
  if (value === null || value === undefined) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

const formatThousands = (value: number | null) => {
  if (value === null || value === undefined) return '-';
  return new Intl.NumberFormat('id-ID').format(value);
};

const createVehicleTypeSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  name: z.string().min(1, 'Name is required'),
  capacityKg: z.string().min(1, 'Capacity (KG) is required'),
  capacityCbm: z.string().optional(),
  lengthM: z.string().optional(),
  widthM: z.string().optional(),
  heightM: z.string().optional(),
  costPerTripIdr: z.string().optional(),
  axles: z.string().optional(),
  wheels: z.string().optional(),
  suitableFor: z.array(z.string()).min(1, 'Select at least one option'),
});

type CreateVehicleTypeForm = z.infer<typeof createVehicleTypeSchema>;

export function VehicleTypesPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['vehicle-types', { search, page }],
    queryFn: () =>
      api.get<PaginatedResponse>(`/vehicle-types?search=${search}&page=${page}&limit=10`),
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateVehicleTypeForm) => api.post('/vehicle-types', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicle-types'] });
      setDialogOpen(false);
      reset();
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<CreateVehicleTypeForm>({
    resolver: zodResolver(createVehicleTypeSchema),
    defaultValues: {
      suitableFor: [],
    },
  });

  const onSubmit = (data: CreateVehicleTypeForm) => {
    createMutation.mutate(data);
  };

  const vehicleTypes = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.ceil(total / 10);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Vehicle Types</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Vehicle Type
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Vehicle Type</DialogTitle>
              <DialogDescription>Add a new vehicle type configuration.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="code">Code</Label>
                  <Input id="code" {...register('code')} />
                  {errors.code && (
                    <p className="text-sm text-red-500">{errors.code.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" {...register('name')} />
                  {errors.name && (
                    <p className="text-sm text-red-500">{errors.name.message}</p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="capacityKg">Capacity (KG)</Label>
                  <Input id="capacityKg" type="number" {...register('capacityKg')} />
                  {errors.capacityKg && (
                    <p className="text-sm text-red-500">{errors.capacityKg.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="capacityCbm">Capacity (CBM)</Label>
                  <Input id="capacityCbm" type="number" step="0.01" {...register('capacityCbm')} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="lengthM">Length (m)</Label>
                  <Input id="lengthM" type="number" step="0.01" {...register('lengthM')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="widthM">Width (m)</Label>
                  <Input id="widthM" type="number" step="0.01" {...register('widthM')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="heightM">Height (m)</Label>
                  <Input id="heightM" type="number" step="0.01" {...register('heightM')} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="costPerTripIdr">Cost/Trip (IDR)</Label>
                  <Input id="costPerTripIdr" type="number" {...register('costPerTripIdr')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="axles">Axles</Label>
                  <Input id="axles" type="number" {...register('axles')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="wheels">Wheels</Label>
                  <Input id="wheels" type="number" {...register('wheels')} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Suitable For</Label>
                <Controller
                  name="suitableFor"
                  control={control}
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-4">
                      {suitableForOptions.map((option) => (
                        <div key={option.value} className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            id={`suitable-${option.value}`}
                            checked={field.value?.includes(option.value)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                field.onChange([...(field.value || []), option.value]);
                              } else {
                                field.onChange(
                                  (field.value || []).filter((v: string) => v !== option.value)
                                );
                              }
                            }}
                            className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                          />
                          <Label htmlFor={`suitable-${option.value}`} className="text-sm font-normal">
                            {option.label}
                          </Label>
                        </div>
                      ))}
                    </div>
                  )}
                />
                {errors.suitableFor && (
                  <p className="text-sm text-red-500">{errors.suitableFor.message}</p>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search vehicle types..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="pl-9"
        />
      </div>

      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Capacity KG</TableHead>
              <TableHead>Capacity CBM</TableHead>
              <TableHead>Dimensions (LxWxH m)</TableHead>
              <TableHead>Cost/Trip</TableHead>
              <TableHead>Wheels</TableHead>
              <TableHead>Suitable For</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[70px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-8">
                  Loading...
                </TableCell>
              </TableRow>
            ) : vehicleTypes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                  No vehicle types found
                </TableCell>
              </TableRow>
            ) : (
              vehicleTypes.map((vt) => (
                <TableRow key={vt.id}>
                  <TableCell className="font-medium">{vt.code}</TableCell>
                  <TableCell>{vt.name}</TableCell>
                  <TableCell>{formatThousands(vt.capacityKg)}</TableCell>
                  <TableCell>{vt.capacityCbm || '-'}</TableCell>
                  <TableCell>
                    {vt.lengthM && vt.widthM && vt.heightM
                      ? `${vt.lengthM}x${vt.widthM}x${vt.heightM}`
                      : '-'}
                  </TableCell>
                  <TableCell>{formatIDR(vt.costPerTripIdr)}</TableCell>
                  <TableCell>{vt.wheels || '-'}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {vt.suitableFor?.map((s) => (
                        <Badge key={s} variant="outline">
                          {s}
                        </Badge>
                      )) || '-'}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={vt.isActive ? 'default' : 'secondary'}
                    >
                      {vt.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem>
                          <Pencil className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600">
                          <Trash2 className="mr-2 h-4 w-4" />
                          Deactivate
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {(page - 1) * 10 + 1} to {Math.min(page * 10, total)} of {total} results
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
