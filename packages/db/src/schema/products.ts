import { pgTable, uuid, varchar, boolean, timestamp, numeric, integer, index } from 'drizzle-orm/pg-core';

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sku: varchar('sku', { length: 50 }).unique().notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    category: varchar('category', { length: 30 }).notNull(),
    unitSize: varchar('unit_size', { length: 50 }).notNull(),
    unitsPerCase: integer('units_per_case').notNull(),
    caseLengthCm: numeric('case_length_cm', { precision: 10, scale: 2 }).notNull(),
    caseWidthCm: numeric('case_width_cm', { precision: 10, scale: 2 }).notNull(),
    caseHeightCm: numeric('case_height_cm', { precision: 10, scale: 2 }).notNull(),
    caseWeightKg: numeric('case_weight_kg', { precision: 10, scale: 2 }).notNull(),
    caseVolumeCbm: numeric('case_volume_cbm', { precision: 10, scale: 6 }).notNull(),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('products_category_idx').on(table.category),
    index('products_sku_idx').on(table.sku),
  ],
);
