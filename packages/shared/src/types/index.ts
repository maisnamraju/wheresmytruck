import type { z } from 'zod';
import type { loginSchema, registerSchema } from '../schemas/auth.js';
import type {
  createOrganizationSchema,
  updateOrganizationSchema,
} from '../schemas/organization.js';
import type { createUserSchema, updateUserSchema } from '../schemas/user.js';
import type { createVehicleSchema, updateVehicleSchema } from '../schemas/vehicle.js';
import type {
  createDistributorSchema,
  updateDistributorSchema,
} from '../schemas/distributor.js';
import type { createPlantSchema, updatePlantSchema } from '../schemas/plant.js';
import type {
  paginationSchema,
  searchSchema,
  sortSchema,
  listQuerySchema,
} from '../schemas/common.js';
import type {
  createDeliveryOrderSchema,
  updateDeliveryOrderSchema,
} from '../schemas/delivery-order.js';
import type {
  confirmationCreateSchema,
  confirmationUpdateSchema,
} from '../schemas/confirmation.js';

// Auth types
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;

// Organization types
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

// User types
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

// Vehicle types
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;

// Distributor types
export type CreateDistributorInput = z.infer<typeof createDistributorSchema>;
export type UpdateDistributorInput = z.infer<typeof updateDistributorSchema>;

// Plant types
export type CreatePlantInput = z.infer<typeof createPlantSchema>;
export type UpdatePlantInput = z.infer<typeof updatePlantSchema>;

// Query types
export type PaginationInput = z.infer<typeof paginationSchema>;
export type SearchInput = z.infer<typeof searchSchema>;
export type SortInput = z.infer<typeof sortSchema>;
export type ListQueryInput = z.infer<typeof listQuerySchema>;

// Delivery order types
export type CreateDeliveryOrderInput = z.infer<typeof createDeliveryOrderSchema>;
export type UpdateDeliveryOrderInput = z.infer<typeof updateDeliveryOrderSchema>;

// Confirmation types
export type ConfirmationCreateInput = z.infer<typeof confirmationCreateSchema>;
export type ConfirmationUpdateInput = z.infer<typeof confirmationUpdateSchema>;

// POD types
import type { submitPodSchema, rejectPodSchema } from '../schemas/pod.js';
export type SubmitPodInput = z.infer<typeof submitPodSchema>;
export type RejectPodInput = z.infer<typeof rejectPodSchema>;

// Cost claim types
import type { submitCostClaimSchema, reviewCostClaimSchema } from '../schemas/cost-claim.js';
export type SubmitCostClaimInput = z.infer<typeof submitCostClaimSchema>;
export type ReviewCostClaimInput = z.infer<typeof reviewCostClaimSchema>;

// Product types
import type { createProductSchema, updateProductSchema } from '../schemas/product.js';
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

// Vehicle type types
import type { createVehicleTypeSchema, updateVehicleTypeSchema } from '../schemas/vehicle-type.js';
export type CreateVehicleTypeInput = z.infer<typeof createVehicleTypeSchema>;
export type UpdateVehicleTypeInput = z.infer<typeof updateVehicleTypeSchema>;

// Consignment types
import type { consignmentCalculateSchema, createConsignmentPlanSchema, dispatchConsignmentPlanSchema } from '../schemas/consignment.js';
export type ConsignmentCalculateInput = z.infer<typeof consignmentCalculateSchema>;
export type CreateConsignmentPlanInput = z.infer<typeof createConsignmentPlanSchema>;
export type DispatchConsignmentPlanInput = z.infer<typeof dispatchConsignmentPlanSchema>;

// Broadcast order types
import type {
  broadcastPlanSchema,
  confirmBroadcastOrderSchema,
  reassignBroadcastOrderSchema,
} from '../schemas/broadcast-order.js';
export type BroadcastPlanInput = z.infer<typeof broadcastPlanSchema>;
export type ConfirmBroadcastOrderInput = z.infer<typeof confirmBroadcastOrderSchema>;
export type ReassignBroadcastOrderInput = z.infer<typeof reassignBroadcastOrderSchema>;
