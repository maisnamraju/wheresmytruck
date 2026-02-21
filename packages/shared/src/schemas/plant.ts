import { z } from 'zod';

export const createPlantSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  city: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

export const updatePlantSchema = createPlantSchema.partial();
