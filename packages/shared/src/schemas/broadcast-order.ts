import { z } from 'zod';

export const broadcastPlanSchema = z.object({
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD format'),
});

export const claimBroadcastOrderSchema = z.object({});

export const confirmBroadcastOrderSchema = z.object({
  vehiclePlate: z.string().min(1, 'Vehicle plate is required'),
  pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD format'),
  pickupTime: z.string().min(1, 'Pickup time is required'),
  etaMdc: z.string().optional(),
  closingDate: z.string().optional(),
  etdVessel: z.string().optional(),
});

export const reassignBroadcastOrderSchema = z.object({
  reason: z.string().optional(),
});
