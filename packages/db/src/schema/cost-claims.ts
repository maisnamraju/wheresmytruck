import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  decimal,
  text,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { trips } from './trips';
import { deliveryOrders } from './delivery-orders';
import { organizations } from './organizations';
import { users } from './users';

export const costClaims = pgTable(
  'cost_claims',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .references(() => trips.id)
      .notNull(),
    deliveryOrderId: uuid('delivery_order_id').references(
      () => deliveryOrders.id
    ),
    vendorOrgId: uuid('vendor_org_id')
      .references(() => organizations.id)
      .notNull(),

    // Claim details
    claimType: varchar('claim_type', { length: 30 }).notNull(),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('IDR'),
    description: text('description'),

    // Supporting documents
    documentKeys: jsonb('document_keys').$type<string[]>().default([]),

    // Approval workflow
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at'),
    reviewNotes: text('review_notes'),

    submittedBy: uuid('submitted_by')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_cost_claim_trip').on(table.tripId),
    index('idx_cost_claim_vendor_org').on(table.vendorOrgId),
    index('idx_cost_claim_status').on(table.status),
    index('idx_cost_claim_type').on(table.claimType),
  ]
);
