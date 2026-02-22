import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['uht_milk', 'condensed_milk', 'powdered_milk', 'growing_up_milk', 'maternal_milk']),
  unitSize: z.string().min(1),
  unitsPerCase: z.number().int().positive(),
  caseLengthCm: z.number().positive(),
  caseWidthCm: z.number().positive(),
  caseHeightCm: z.number().positive(),
  caseWeightKg: z.number().positive(),
});

export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});
