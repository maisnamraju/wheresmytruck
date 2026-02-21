import { z } from 'zod';
import { OrganizationType } from '../constants.js';

export const createOrganizationSchema = z.object({
  name: z.string().min(1),
  type: z.enum([OrganizationType.SHIPPER, OrganizationType.TRANSPORTER]),
  code: z.string().optional(),
});

export const updateOrganizationSchema = createOrganizationSchema.partial().extend({
  isActive: z.boolean().optional(),
});
