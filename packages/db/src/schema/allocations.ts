import { pgTable, uuid, varchar, date, timestamp, index } from 'drizzle-orm/pg-core';
import { deliveryOrders } from './delivery-orders';
import { organizations } from './organizations';

export const allocations = pgTable(
  'allocations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),
    transporterOrgId: uuid('transporter_org_id')
      .references(() => organizations.id)
      .notNull(),
    allocationDate: date('allocation_date').notNull(),
    allocationBatch: varchar('allocation_batch', { length: 20 }).notNull(), // 'morning' | 'evening'
    status: varchar('status', { length: 30 }).notNull().default('pending'), // 'pending' | 'confirmed' | 'not_confirmed' | 'expired'
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('allocations_delivery_order_id_idx').on(table.deliveryOrderId),
    index('allocations_transporter_org_id_idx').on(table.transporterOrgId),
    index('allocations_status_idx').on(table.status),
    index('allocations_allocation_date_idx').on(table.allocationDate),
  ],
);
