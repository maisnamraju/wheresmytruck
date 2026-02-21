import { pgTable, uuid, varchar, boolean, timestamp, numeric, index } from 'drizzle-orm/pg-core';

export const distributors = pgTable(
  'distributors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    distributorCode: varchar('distributor_code', { length: 50 }).unique().notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    city: varchar('city', { length: 100 }),
    province: varchar('province', { length: 100 }),
    latitude: numeric('latitude', { precision: 10, scale: 7 }),
    longitude: numeric('longitude', { precision: 10, scale: 7 }),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('distributors_city_idx').on(table.city),
  ],
);
