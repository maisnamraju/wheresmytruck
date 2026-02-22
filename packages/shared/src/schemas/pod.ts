import { z } from 'zod';

export const submitPodSchema = z.object({
  deliveryOrderId: z.string().uuid(),
  doNumber: z.string().min(1),
  distributorId: z.string().uuid().optional(),
  distributorName: z.string().min(1),
  vehiclePlate: z.string().min(1),
  documentKey: z.string().min(1),
  tripId: z.string().uuid().optional(),
});

export const rejectPodSchema = z.object({
  rejectionReason: z.string().min(1, 'Rejection reason is required'),
});

export type SubmitPodInput = z.infer<typeof submitPodSchema>;
export type RejectPodInput = z.infer<typeof rejectPodSchema>;
