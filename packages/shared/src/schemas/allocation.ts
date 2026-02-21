import { z } from 'zod';
import { AllocationStatus, OrderCategory } from '../constants.js';

export const AllocationStatusEnum = z.enum([
  AllocationStatus.PENDING,
  AllocationStatus.CONFIRMED,
  AllocationStatus.NOT_CONFIRMED,
  AllocationStatus.EXPIRED,
]);

export const OrderCategoryEnum = z.enum([
  OrderCategory.GT_LAND,
  OrderCategory.GT_SEA,
  OrderCategory.MT,
  OrderCategory.STO,
]);

export const allocationImportSchema = z.object({
  doNumber: z.string().min(1),
  category: OrderCategoryEnum,
  plantCode: z.string().min(1),
  shipToParty: z.string().optional(),
  distributorCode: z.string().min(1),
  incoterms: z.string().optional(),
  volumeCbm: z.string().optional(),
  weightKg: z.string().optional(),
  pieces: z.coerce.number().int().nonnegative().optional(),
  transporterCode: z.string().min(1),
});

export const allocationListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  status: AllocationStatusEnum.optional(),
  transporterOrgId: z.string().uuid().optional(),
  search: z.string().optional(),
});
