import { pgTable, uuid, timestamp, index, unique } from 'drizzle-orm/pg-core';
import { distributors } from './distributors';
import { organizations } from './organizations';

export const distributorReceivers = pgTable(
  'distributor_receivers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    distributorId: uuid('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    receiverOrgId: uuid('receiver_org_id')
      .references(() => organizations.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('distributor_receivers_distributor_id_idx').on(table.distributorId),
    index('distributor_receivers_receiver_org_id_idx').on(table.receiverOrgId),
    unique('distributor_receivers_unique').on(table.distributorId, table.receiverOrgId),
  ],
);
