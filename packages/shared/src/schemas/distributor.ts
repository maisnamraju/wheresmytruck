import { z } from 'zod';

export const createDistributorSchema = z.object({
  distributorCode: z.string().min(1),
  name: z.string().min(1),
  city: z.string().optional(),
  province: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export const updateDistributorSchema = createDistributorSchema.partial().extend({
  isActive: z.boolean().optional(),
});
