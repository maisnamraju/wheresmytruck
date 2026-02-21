import { z } from 'zod';
import { UserRole } from '../constants.js';

export const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
  role: z.enum([
    UserRole.FFI_ADMIN,
    UserRole.FFI_PLANNER,
    UserRole.VENDOR_PLANNER,
    UserRole.DRIVER,
    UserRole.KRANI,
  ]),
  organizationId: z.string().uuid().optional(),
  phone: z.string().optional(),
});

export const updateUserSchema = createUserSchema.partial().extend({
  password: z.string().min(6).optional(),
});
