import { z } from 'zod';

export const createVehicleTypeSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  capacityKg: z.number().int().positive(),
  capacityCbm: z.number().positive(),
  lengthM: z.number().positive(),
  widthM: z.number().positive(),
  heightM: z.number().positive(),
  costPerTripIdr: z.number().int().positive(),
  axles: z.number().int().positive(),
  wheels: z.number().int().positive(),
  suitableFor: z.array(z.enum(['GT_LAND', 'GT_SEA', 'MT', 'STO'])).min(1),
});

export const updateVehicleTypeSchema = createVehicleTypeSchema.partial().extend({
  isActive: z.boolean().optional(),
});
