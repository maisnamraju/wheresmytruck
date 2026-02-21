import { pgTable, uuid, varchar, boolean, timestamp, numeric, index } from 'drizzle-orm/pg-core';
import { organizations } from './organizations';

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id)
      .notNull(),
    plateNumber: varchar('plate_number', { length: 20 }).unique().notNull(),
    type: varchar('type', { length: 100 }), // e.g. 'Built Up (BUP)', 'Container'
    capacityCbm: numeric('capacity_cbm', { precision: 10, scale: 2 }),
    capacityKg: numeric('capacity_kg', { precision: 10, scale: 2 }),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('vehicles_organization_id_idx').on(table.organizationId),
  ],
);
