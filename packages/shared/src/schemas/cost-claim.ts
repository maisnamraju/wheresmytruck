import { z } from 'zod';

export const CostClaimTypeEnum = z.enum(['overnight', 'toll', 'other']);
export const CostClaimStatusEnum = z.enum(['pending', 'approved', 'rejected']);

export const submitCostClaimSchema = z.object({
  tripId: z.string().uuid(),
  deliveryOrderId: z.string().uuid().optional(),
  claimType: CostClaimTypeEnum,
  amount: z.number().positive(),
  description: z.string().optional(),
  documentKeys: z.array(z.string()).default([]),
});

export const reviewCostClaimSchema = z.object({
  reviewNotes: z.string().optional(),
});

export type SubmitCostClaimInput = z.infer<typeof submitCostClaimSchema>;
export type ReviewCostClaimInput = z.infer<typeof reviewCostClaimSchema>;
