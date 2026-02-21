import { z } from 'zod';

export const confirmationCreateSchema = z
  .object({
    allocationId: z.string().uuid(),
    status: z.enum(['confirmed', 'not_confirmed']),
    vehiclePlate: z.string().min(4).optional(),
    pickupDate: z.string().optional(), // YYYY-MM-DD
    pickupTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    etaMdc: z.string().optional(), // ISO datetime
    exception: z.boolean().optional(),
    // Sea freight only
    closingDate: z.string().optional(),
    etdVessel: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.status === 'confirmed') {
        return data.vehiclePlate && data.pickupDate && data.pickupTime;
      }
      return true;
    },
    { message: 'Vehicle plate, pickup date and time are required when confirming' },
  );

export const confirmationUpdateSchema = z.object({
  vehiclePlate: z.string().min(4).optional(),
  pickupDate: z.string().optional(),
  pickupTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  etaMdc: z.string().optional(),
  exception: z.boolean().optional(),
  closingDate: z.string().optional(),
  etdVessel: z.string().optional(),
});
