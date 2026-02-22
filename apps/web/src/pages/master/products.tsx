import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api } from '@/lib/api';

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitSize: string;
  unitsPerCase: number;
  caseLengthCm: number | null;
  caseWidthCm: number | null;
  caseHeightCm: number | null;
  caseWeightKg: string | null;
  caseVolumeCbm: string | null;
  isActive: boolean;
  createdAt: string;
}

interface PaginatedResponse {
  data: Product[];
  total: number;
  page: number;
  limit: number;
}

const categoryDisplayMap: Record<string, string> = {
  uht_milk: 'UHT Milk',
  condensed_milk: 'Condensed Milk',
  powdered_milk: 'Powdered Milk',
  growing_up_milk: 'Growing Up Milk',
  maternal_milk: 'Maternal Milk',
};

const createProductSchema = z.object({
  sku: z.string().min(1, 'SKU is required'),
  name: z.string().min(1, 'Name is required'),
  category: z.string().min(1, 'Category is required'),
  unitSize: z.string().min(1, 'Unit size is required'),
  unitsPerCase: z.string().min(1, 'Pcs/Case is required'),
  caseLengthCm: z.string().optional(),
  caseWidthCm: z.string().optional(),
  caseHeightCm: z.string().optional(),
  caseWeightKg: z.string().optional(),
});

type CreateProductForm = z.infer<typeof createProductSchema>;

export function ProductsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['products', { search, page }],
    queryFn: () =>
      api.get<PaginatedResponse>(`/products?search=${search}&page=${page}&limit=10`),
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateProductForm) => api.post('/products', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setDialogOpen(false);
      reset();
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<CreateProductForm>({
    resolver: zodResolver(createProductSchema),
  });

  const onSubmit = (data: CreateProductForm) => {
    createMutation.mutate(data);
  };

  const products = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.ceil(total / 10);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Products</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Product
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Product</DialogTitle>
              <DialogDescription>Add a new product to the catalog.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="sku">SKU</Label>
                <Input id="sku" {...register('sku')} />
                {errors.sku && (
                  <p className="text-sm text-red-500">{errors.sku.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" {...register('name')} />
                {errors.name && (
                  <p className="text-sm text-red-500">{errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Select onValueChange={(value) => setValue('category', value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="uht_milk">UHT Milk</SelectItem>
                    <SelectItem value="condensed_milk">Condensed Milk</SelectItem>
                    <SelectItem value="powdered_milk">Powdered Milk</SelectItem>
                    <SelectItem value="growing_up_milk">Growing Up Milk</SelectItem>
                    <SelectItem value="maternal_milk">Maternal Milk</SelectItem>
                  </SelectContent>
                </Select>
                {errors.category && (
                  <p className="text-sm text-red-500">{errors.category.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="unitSize">Unit Size</Label>
                <Input id="unitSize" {...register('unitSize')} />
                {errors.unitSize && (
                  <p className="text-sm text-red-500">{errors.unitSize.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="unitsPerCase">Pcs/Case</Label>
                <Input id="unitsPerCase" type="number" {...register('unitsPerCase')} />
                {errors.unitsPerCase && (
                  <p className="text-sm text-red-500">{errors.unitsPerCase.message}</p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="caseLengthCm">Length (cm)</Label>
                  <Input id="caseLengthCm" type="number" {...register('caseLengthCm')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="caseWidthCm">Width (cm)</Label>
                  <Input id="caseWidthCm" type="number" {...register('caseWidthCm')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="caseHeightCm">Height (cm)</Label>
                  <Input id="caseHeightCm" type="number" {...register('caseHeightCm')} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="caseWeightKg">Case Weight (kg)</Label>
                <Input id="caseWeightKg" type="number" step="0.01" {...register('caseWeightKg')} />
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
          placeholder="Search products..."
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
              <TableHead>SKU</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Unit Size</TableHead>
              <TableHead>Pcs/Case</TableHead>
              <TableHead>Case Weight (kg)</TableHead>
              <TableHead>Case Volume (CBM)</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[70px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8">
                  Loading...
                </TableCell>
              </TableRow>
            ) : products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  No products found
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-medium">{product.sku}</TableCell>
                  <TableCell>{product.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {categoryDisplayMap[product.category] || product.category}
                    </Badge>
                  </TableCell>
                  <TableCell>{product.unitSize}</TableCell>
                  <TableCell>{product.unitsPerCase}</TableCell>
                  <TableCell>{product.caseWeightKg || '-'}</TableCell>
                  <TableCell>{product.caseVolumeCbm || '-'}</TableCell>
                  <TableCell>
                    <Badge
                      variant={product.isActive ? 'default' : 'secondary'}
                    >
                      {product.isActive ? 'Active' : 'Inactive'}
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
