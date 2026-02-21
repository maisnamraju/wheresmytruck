import { z } from 'zod';

export const createVehicleSchema = z.object({
  organizationId: z.string().uuid(),
  plateNumber: z.string().min(1),
  type: z.string().optional(),
  capacityCbm: z.number().positive().optional(),
  capacityKg: z.number().positive().optional(),
});

export const updateVehicleSchema = createVehicleSchema.partial().extend({
  isActive: z.boolean().optional(),
});
