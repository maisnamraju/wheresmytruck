import { z } from 'zod';
import { OrderCategory } from '../constants.js';

export const createDeliveryOrderSchema = z.object({
  doNumber: z.string().min(1),
  category: z.enum([OrderCategory.GT_LAND, OrderCategory.GT_SEA, OrderCategory.MT, OrderCategory.STO]),
  plantId: z.string().uuid(),
  distributorId: z.string().uuid(),
  incoterms: z.string().optional(),
  volumeCbm: z.string().optional(),
  weightKg: z.string().optional(),
  pieceCount: z.number().int().positive().optional(),
  shipToParty: z.string().optional(),
});

export const updateDeliveryOrderSchema = createDeliveryOrderSchema.partial();
