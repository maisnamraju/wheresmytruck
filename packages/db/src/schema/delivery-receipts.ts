import { pgTable, uuid, varchar, text, timestamp, index } from 'drizzle-orm/pg-core';
import { deliveryOrders } from './delivery-orders';
import { trips } from './trips';
import { users } from './users';

export const deliveryReceipts = pgTable(
  'delivery_receipts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),
    tripId: uuid('trip_id')
      .references(() => trips.id)
      .notNull(),
    receivedBy: uuid('received_by')
      .references(() => users.id)
      .notNull(),
    status: varchar('status', { length: 20 }).notNull(), // 'accepted' | 'partial' | 'rejected'
    receivedQuantity: text('received_quantity'),
    damagedQuantity: text('damaged_quantity'),
    missingQuantity: text('missing_quantity'),
    reason: text('reason'),
    photoKeys: text('photo_keys').array(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('delivery_receipts_do_id_idx').on(table.deliveryOrderId),
    index('delivery_receipts_trip_id_idx').on(table.tripId),
    index('delivery_receipts_received_by_idx').on(table.receivedBy),
  ],
);
