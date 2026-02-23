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

export const dispatchConsignmentPlanSchema = z.object({
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vendorPriorities: z.array(z.object({
    slotIndex: z.number().int().min(0),
    vendors: z.array(z.string().uuid()).min(1),
  })).min(1),
});
