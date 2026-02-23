import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Package } from 'lucide-react';

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitSize: string;
  unitsPerCase: number;
  caseWeightKg: string;
  caseVolumeCbm: string;
}

interface StepProductSelectionProps {
  products: Product[];
  quantities: Record<string, number>;
  selectedCategory: string;
  totalCases: number;
  totalWeight: number;
  totalVolume: number;
  onQuantityChange: (productId: string, quantity: number) => void;
  onCategoryChange: (category: string) => void;
}

const categoryOptions = [
  { value: '', label: 'All Categories' },
  { value: 'uht_milk', label: 'UHT Milk' },
  { value: 'condensed_milk', label: 'Condensed Milk' },
  { value: 'powdered_milk', label: 'Powdered Milk' },
  { value: 'growing_up_milk', label: 'Growing Up Milk' },
  { value: 'maternal_milk', label: 'Maternal Milk' },
];

export function StepProductSelection({
  products,
  quantities,
  selectedCategory,
  totalCases,
  totalWeight,
  totalVolume,
  onQuantityChange,
  onCategoryChange,
}: StepProductSelectionProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Package className="h-5 w-5" />
          Select Products
        </h2>
        <Select
          value={selectedCategory || '_all'}
          onValueChange={(val) => onCategoryChange(val === '_all' ? '' : val)}
        >
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter category" />
          </SelectTrigger>
          <SelectContent>
            {categoryOptions.map((opt) => (
              <SelectItem key={opt.value || '_all'} value={opt.value || '_all'}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border bg-white overflow-auto max-h-[500px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[200px]">Product</TableHead>
              <TableHead>Unit</TableHead>
              <TableHead>Pcs/Case</TableHead>
              <TableHead>Wt (kg)</TableHead>
              <TableHead className="min-w-[100px]">Cases</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product) => (
              <TableRow key={product.id}>
                <TableCell>
                  <div className="text-sm font-medium">{product.name}</div>
                  <div className="text-xs text-muted-foreground">{product.sku}</div>
                </TableCell>
                <TableCell className="text-sm">{product.unitSize}</TableCell>
                <TableCell className="text-sm">{product.unitsPerCase}</TableCell>
                <TableCell className="text-sm">{product.caseWeightKg}</TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={0}
                    className="w-20 h-8"
                    value={quantities[product.id] || ''}
                    onChange={(e) => onQuantityChange(product.id, Number(e.target.value) || 0)}
                    placeholder="0"
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-3 pb-3 text-center">
            <p className="text-xs text-muted-foreground">Total Cases</p>
            <p className="text-xl font-bold">{totalCases}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3 text-center">
            <p className="text-xs text-muted-foreground">Total Weight</p>
            <p className="text-xl font-bold">{totalWeight.toFixed(1)} kg</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3 text-center">
            <p className="text-xs text-muted-foreground">Total Volume</p>
            <p className="text-xl font-bold">{totalVolume.toFixed(4)} CBM</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
