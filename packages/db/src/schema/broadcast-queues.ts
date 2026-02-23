import { pgTable, uuid, varchar, integer, timestamp, index, unique } from 'drizzle-orm/pg-core';
import { consignmentPlans } from './consignment-plans';
import { vehicleTypes } from './vehicle-types';
import { organizations } from './organizations';
import { broadcastOrders } from './broadcast-orders';

export const broadcastQueues = pgTable(
  'broadcast_queues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    consignmentPlanId: uuid('consignment_plan_id')
      .references(() => consignmentPlans.id)
      .notNull(),
    slotIndex: integer('slot_index').notNull(),
    vehicleTypeId: uuid('vehicle_type_id')
      .references(() => vehicleTypes.id)
      .notNull(),
    vendorOrgId: uuid('vendor_org_id')
      .references(() => organizations.id)
      .notNull(),
    priority: integer('priority').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    broadcastOrderId: uuid('broadcast_order_id').references(() => broadcastOrders.id),
    activatedAt: timestamp('activated_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    unique('broadcast_queues_plan_slot_priority_uniq').on(
      table.consignmentPlanId,
      table.slotIndex,
      table.priority,
    ),
    index('broadcast_queues_status_idx').on(table.status),
    index('broadcast_queues_expires_at_idx').on(table.expiresAt),
    index('broadcast_queues_consignment_plan_id_idx').on(table.consignmentPlanId),
  ],
);
