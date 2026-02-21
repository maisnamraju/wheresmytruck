import { z } from 'zod';

export const DeliveryStatusEnum = z.enum([
  'planned',
  'entrance_mdc',
  'stuffing_start',
  'stuffing_finish',
  'exit_mdc',
  'arrival_destination',
  'unloading_start',
  'unloading_finish',
  'completed',
]);

export const entranceMdcSchema = z.object({
  deliveryOrderIds: z.array(z.string().uuid()).min(1),
  vehiclePlateVerified: z.string().min(1),
  driverPhone: z.string().min(1),
  hasKtp: z.boolean(),
  hasSim: z.boolean(),
  hasStnk: z.boolean(),
  hasKir: z.boolean(),
  truckPhotoKey: z.string().min(1),
});

export const stuffingSchema = z.object({
  deliveryOrderId: z.string().uuid(),
  action: z.enum(['start', 'finish']),
});

export const exitMdcSchema = z.object({
  deliveryOrderId: z.string().uuid(),
  volume: z.number().positive(),
  vehicleNo: z.string().min(1),
  driverPhone: z.string().min(1),
});

export const arrivalSchema = z.object({
  deliveryOrderId: z.string().uuid(),
});

export const unloadingSchema = z.object({
  deliveryOrderId: z.string().uuid(),
  action: z.enum(['start', 'finish']),
});
