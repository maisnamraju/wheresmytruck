import { z } from 'zod';
import { UserRole } from '../constants.js';

export const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
  role: z.enum([
    UserRole.ADMIN,
    UserRole.SENDER_MANAGER,
    UserRole.SENDER_ASSISTANT,
    UserRole.TRANSPORTER_MANAGER,
    UserRole.TRANSPORTER_DRIVER,
    UserRole.RECEIVER_MANAGER,
    UserRole.RECEIVER_ASSISTANT,
  ]),
  organizationId: z.string().uuid().optional(),
  phone: z.string().optional(),
});

export const updateUserSchema = createUserSchema.partial().extend({
  password: z.string().min(6).optional(),
});
