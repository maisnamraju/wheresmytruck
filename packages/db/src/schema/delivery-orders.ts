import { pgTable, uuid, varchar, timestamp, decimal, integer, index } from 'drizzle-orm/pg-core';
import { plants } from './plants';
import { distributors } from './distributors';

export const deliveryOrders = pgTable(
  'delivery_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    doNumber: varchar('do_number', { length: 50 }).unique().notNull(),
    category: varchar('category', { length: 20 }).notNull(), // 'GT_LAND' | 'GT_SEA' | 'MT' | 'STO'
    plantId: uuid('plant_id')
      .references(() => plants.id)
      .notNull(),
    distributorId: uuid('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    incoterms: varchar('incoterms', { length: 100 }),
    volumeCbm: decimal('volume_cbm', { precision: 10, scale: 4 }),
    weightKg: decimal('weight_kg', { precision: 10, scale: 4 }),
    pieceCount: integer('piece_count'),
    shipToParty: varchar('ship_to_party', { length: 255 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('delivery_orders_category_idx').on(table.category),
    index('delivery_orders_plant_id_idx').on(table.plantId),
    index('delivery_orders_distributor_id_idx').on(table.distributorId),
  ],
);
