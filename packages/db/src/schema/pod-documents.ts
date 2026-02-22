import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { deliveryOrders } from './delivery-orders';
import { trips } from './trips';
import { organizations } from './organizations';
import { distributors } from './distributors';
import { users } from './users';

export const podDocuments = pgTable(
  'pod_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),
    tripId: uuid('trip_id').references(() => trips.id),

    // Vendor and distributor info
    vendorOrgId: uuid('vendor_org_id')
      .references(() => organizations.id)
      .notNull(),
    distributorId: uuid('distributor_id').references(() => distributors.id),
    distributorName: varchar('distributor_name', { length: 255 }),

    // Vehicle info
    vehiclePlate: varchar('vehicle_plate', { length: 20 }).notNull(),

    // Document
    documentKey: varchar('document_key', { length: 500 }).notNull(),
    documentUrl: varchar('document_url', { length: 1000 }),

    // Status
    status: varchar('status', { length: 30 }).notNull().default('submitted'),
    verifiedBy: uuid('verified_by').references(() => users.id),
    verifiedAt: timestamp('verified_at'),
    rejectionReason: varchar('rejection_reason', { length: 500 }),

    submittedBy: uuid('submitted_by')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_pod_delivery_order').on(table.deliveryOrderId),
    index('idx_pod_vendor_org').on(table.vendorOrgId),
    index('idx_pod_status').on(table.status),
    index('idx_pod_trip').on(table.tripId),
  ]
);
