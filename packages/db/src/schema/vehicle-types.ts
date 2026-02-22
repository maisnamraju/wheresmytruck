import { pgTable, uuid, varchar, boolean, timestamp, numeric, integer, index, text } from 'drizzle-orm/pg-core';

export const vehicleTypes = pgTable(
  'vehicle_types',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 30 }).unique().notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    capacityKg: integer('capacity_kg').notNull(),
    capacityCbm: numeric('capacity_cbm', { precision: 10, scale: 2 }).notNull(),
    lengthM: numeric('length_m', { precision: 10, scale: 2 }).notNull(),
    widthM: numeric('width_m', { precision: 10, scale: 2 }).notNull(),
    heightM: numeric('height_m', { precision: 10, scale: 2 }).notNull(),
    costPerTripIdr: integer('cost_per_trip_idr').notNull(),
    axles: integer('axles').notNull(),
    wheels: integer('wheels').notNull(),
    suitableFor: text('suitable_for').array().notNull(),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('vehicle_types_code_idx').on(table.code),
  ],
);
