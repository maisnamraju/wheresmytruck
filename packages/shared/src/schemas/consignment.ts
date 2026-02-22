import { z } from 'zod';

export const consignmentCalculateSchema = z.object({
  items: z.array(z.object({
    productId: z.string().uuid(),
    caseQuantity: z.number().int().positive(),
  })).min(1),
  plantId: z.string().uuid(),
  distributorId: z.string().uuid(),
  category: z.enum(['GT_LAND', 'GT_SEA', 'MT', 'STO']),
});

export const createConsignmentPlanSchema = z.object({
  plantId: z.string().uuid(),
  distributorId: z.string().uuid(),
  category: z.enum(['GT_LAND', 'GT_SEA', 'MT', 'STO']),
  items: z.array(z.object({
    productId: z.string().uuid(),
    caseQuantity: z.number().int().positive(),
  })).min(1),
  selectedRecommendationIndex: z.number().int().min(0).max(2),
});
