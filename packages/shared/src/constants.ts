export const UserRole = {
  ADMIN: 'admin',
  SENDER_MANAGER: 'sender_manager',
  SENDER_ASSISTANT: 'sender_assistant',
  TRANSPORTER_MANAGER: 'transporter_manager',
  TRANSPORTER_DRIVER: 'transporter_driver',
  RECEIVER_MANAGER: 'receiver_manager',
  RECEIVER_ASSISTANT: 'receiver_assistant',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const SENDER_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.SENDER_MANAGER, UserRole.SENDER_ASSISTANT];
export const SENDER_ADMIN_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.SENDER_MANAGER];
export const TRANSPORTER_ROLES: UserRole[] = [UserRole.TRANSPORTER_MANAGER, UserRole.TRANSPORTER_DRIVER];
export const RECEIVER_ROLES: UserRole[] = [UserRole.RECEIVER_MANAGER, UserRole.RECEIVER_ASSISTANT];
export const ORG_SCOPED_ROLES: UserRole[] = [...TRANSPORTER_ROLES, ...RECEIVER_ROLES];

export const OrganizationType = {
  SENDER: 'sender',
  TRANSPORTER: 'transporter',
  RECEIVER: 'receiver',
} as const;
export type OrganizationType = (typeof OrganizationType)[keyof typeof OrganizationType];

export const OrderCategory = {
  GT_LAND: 'GT_LAND',
  GT_SEA: 'GT_SEA',
  MT: 'MT',
  STO: 'STO',
} as const;
export type OrderCategory = (typeof OrderCategory)[keyof typeof OrderCategory];

export const AllocationStatus = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  NOT_CONFIRMED: 'not_confirmed',
  EXPIRED: 'expired',
} as const;
export type AllocationStatus = (typeof AllocationStatus)[keyof typeof AllocationStatus];

export const ConfirmationStatus = {
  CONFIRMED: 'confirmed',
  NOT_CONFIRMED: 'not_confirmed',
} as const;
export type ConfirmationStatus = (typeof ConfirmationStatus)[keyof typeof ConfirmationStatus];

export const DeliveryStatus = {
  PLANNED: 'planned',
  ENTRANCE_MDC: 'entrance_mdc',
  STUFFING_START: 'stuffing_start',
  STUFFING_FINISH: 'stuffing_finish',
  EXIT_MDC: 'exit_mdc',
  ARRIVAL_DESTINATION: 'arrival_destination',
  UNLOADING_START: 'unloading_start',
  UNLOADING_FINISH: 'unloading_finish',
  COMPLETED: 'completed',
} as const;
export type DeliveryStatus = (typeof DeliveryStatus)[keyof typeof DeliveryStatus];

export const TripStatus = {
  PLANNED: 'planned',
  IN_TRANSIT: 'in_transit',
  ARRIVED: 'arrived',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;
export type TripStatus = (typeof TripStatus)[keyof typeof TripStatus];

export const PodStatus = {
  SUBMITTED: 'submitted',
  VERIFIED: 'verified',
  REJECTED: 'rejected',
} as const;
export type PodStatus = (typeof PodStatus)[keyof typeof PodStatus];

export const CostClaimType = {
  OVERNIGHT: 'overnight',
  TOLL: 'toll',
  OTHER: 'other',
} as const;
export type CostClaimType = (typeof CostClaimType)[keyof typeof CostClaimType];

export const CostClaimStatus = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
} as const;
export type CostClaimStatus = (typeof CostClaimStatus)[keyof typeof CostClaimStatus];

export const VALID_TRANSITIONS: Record<DeliveryStatus, readonly DeliveryStatus[]> = {
  [DeliveryStatus.PLANNED]: [DeliveryStatus.ENTRANCE_MDC],
  [DeliveryStatus.ENTRANCE_MDC]: [DeliveryStatus.STUFFING_START],
  [DeliveryStatus.STUFFING_START]: [DeliveryStatus.STUFFING_FINISH],
  [DeliveryStatus.STUFFING_FINISH]: [DeliveryStatus.EXIT_MDC],
  [DeliveryStatus.EXIT_MDC]: [DeliveryStatus.ARRIVAL_DESTINATION],
  [DeliveryStatus.ARRIVAL_DESTINATION]: [DeliveryStatus.UNLOADING_START],
  [DeliveryStatus.UNLOADING_START]: [DeliveryStatus.UNLOADING_FINISH],
  [DeliveryStatus.UNLOADING_FINISH]: [DeliveryStatus.COMPLETED],
  [DeliveryStatus.COMPLETED]: [],
} as const;

export const S3_BUCKETS = {
  podDocuments: 'pod-documents',
  truckPhotos: 'truck-photos',
  driverDocs: 'driver-docs',
  exports: 'exports',
} as const;

export const ProductCategory = {
  UHT_MILK: 'uht_milk',
  CONDENSED_MILK: 'condensed_milk',
  POWDERED_MILK: 'powdered_milk',
  GROWING_UP_MILK: 'growing_up_milk',
  MATERNAL_MILK: 'maternal_milk',
} as const;
export type ProductCategory = (typeof ProductCategory)[keyof typeof ProductCategory];

export const ConsignmentPlanStatus = {
  DRAFT: 'draft',
  CONFIRMED: 'confirmed',
  ORDERED: 'ordered',
  BROADCASTING: 'broadcasting',
  FULFILLED: 'fulfilled',
} as const;
export type ConsignmentPlanStatus = (typeof ConsignmentPlanStatus)[keyof typeof ConsignmentPlanStatus];

export const BroadcastOrderStatus = {
  OPEN: 'open',
  CLAIMED: 'claimed',
  CONFIRMED: 'confirmed',
  EXPIRED: 'expired',
} as const;
export type BroadcastOrderStatus = (typeof BroadcastOrderStatus)[keyof typeof BroadcastOrderStatus];

export const BroadcastQueueStatus = {
  PENDING: 'pending',
  ACTIVE: 'active',
  EXPIRED: 'expired',
  SKIPPED: 'skipped',
  CONFIRMED: 'confirmed',
} as const;
export type BroadcastQueueStatus = (typeof BroadcastQueueStatus)[keyof typeof BroadcastQueueStatus];

export const ReceiptStatus = {
  ACCEPTED: 'accepted',
  PARTIAL: 'partial',
  REJECTED: 'rejected',
} as const;
export type ReceiptStatus = (typeof ReceiptStatus)[keyof typeof ReceiptStatus];

export const LOADING_EFFICIENCY_FACTOR = 0.85;

export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  [UserRole.ADMIN]: ['*'],
  [UserRole.SENDER_MANAGER]: [
    '/dashboard',
    '/pengiriman/darat',
    '/pengiriman/laut',
    '/pengiriman/udara',
    '/allocations',
    '/confirmations',
    '/delivery-status',
    '/pod',
    '/cost-claims',
    '/broadcast-orders',
    '/perencanaan',
    '/operasional',
    '/master/distributors',
    '/master/plants',
    '/master/products',
    '/master/vehicle-types',
    '/master/vehicles',
    '/master/users',
  ],
  [UserRole.SENDER_ASSISTANT]: [
    '/dashboard',
    '/pengiriman/darat',
    '/pengiriman/laut',
    '/pengiriman/udara',
    '/allocations',
    '/confirmations',
    '/delivery-status',
    '/pod',
    '/cost-claims',
    '/broadcast-orders',
    '/operasional',
  ],
  [UserRole.TRANSPORTER_MANAGER]: [
    '/dashboard',
    '/confirmations',
    '/delivery-status',
    '/broadcast-orders',
    '/cost-claims',
    '/operasional',
    '/master/vehicles',
  ],
  [UserRole.TRANSPORTER_DRIVER]: [
    '/delivery-status',
  ],
  [UserRole.RECEIVER_MANAGER]: [
    '/dashboard',
    '/delivery-status',
    '/pod',
    '/team',
  ],
  [UserRole.RECEIVER_ASSISTANT]: [
    '/delivery-status',
    '/pod',
  ],
};

export function hasAccess(role: UserRole | string, path: string): boolean {
  const permissions = ROLE_PERMISSIONS[role as UserRole];
  if (!permissions) return false;
  if (permissions.includes('*')) return true;
  return permissions.includes(path);
}
