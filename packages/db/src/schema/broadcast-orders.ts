import { pgTable, uuid, varchar, date, timestamp, numeric, integer, index } from 'drizzle-orm/pg-core';
import { consignmentPlans } from './consignment-plans';
import { deliveryOrders } from './delivery-orders';
import { vehicleTypes } from './vehicle-types';
import { plants } from './plants';
import { distributors } from './distributors';
import { organizations } from './organizations';
import { users } from './users';

export const broadcastOrders = pgTable(
  'broadcast_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    broadcastCode: varchar('broadcast_code', { length: 50 }).unique().notNull(),
    consignmentPlanId: uuid('consignment_plan_id')
      .references(() => consignmentPlans.id)
      .notNull(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),
    vehicleTypeId: uuid('vehicle_type_id')
      .references(() => vehicleTypes.id)
      .notNull(),
    vehicleTypeCode: varchar('vehicle_type_code', { length: 20 }).notNull(),
    vehicleTypeName: varchar('vehicle_type_name', { length: 100 }).notNull(),
    plantId: uuid('plant_id')
      .references(() => plants.id)
      .notNull(),
    distributorId: uuid('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    category: varchar('category', { length: 20 }).notNull(),
    weightKg: numeric('weight_kg', { precision: 12, scale: 4 }).notNull(),
    volumeCbm: numeric('volume_cbm', { precision: 12, scale: 6 }).notNull(),
    deliveryDate: date('delivery_date').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('open'),
    claimedByOrgId: uuid('claimed_by_org_id').references(() => organizations.id),
    claimedByUserId: uuid('claimed_by_user_id').references(() => users.id),
    claimedAt: timestamp('claimed_at'),
    detailsDeadline: timestamp('details_deadline'),
    round: integer('round').notNull().default(1),
    slotIndex: integer('slot_index'),
    broadcastQueueId: uuid('broadcast_queue_id'),
    expiresAt: timestamp('expires_at').notNull(),
    createdBy: uuid('created_by')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('broadcast_orders_status_idx').on(table.status),
    index('broadcast_orders_consignment_plan_id_idx').on(table.consignmentPlanId),
    index('broadcast_orders_delivery_order_id_idx').on(table.deliveryOrderId),
    index('broadcast_orders_claimed_by_org_id_idx').on(table.claimedByOrgId),
    index('broadcast_orders_expires_at_idx').on(table.expiresAt),
    index('broadcast_orders_delivery_date_idx').on(table.deliveryDate),
  ],
);
