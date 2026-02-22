import { pgTable, uuid, decimal, timestamp, index } from 'drizzle-orm/pg-core';
import { trips } from './trips';
import { users } from './users';

export const locationLogs = pgTable(
  'location_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id').references(() => trips.id).notNull(),
    driverId: uuid('driver_id').references(() => users.id).notNull(),
    latitude: decimal('latitude', { precision: 10, scale: 7 }).notNull(),
    longitude: decimal('longitude', { precision: 10, scale: 7 }).notNull(),
    accuracy: decimal('accuracy', { precision: 6, scale: 1 }),
    speed: decimal('speed', { precision: 5, scale: 1 }),
    heading: decimal('heading', { precision: 5, scale: 1 }),
    timestamp: timestamp('timestamp').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('location_logs_trip_id_idx').on(table.tripId),
    index('location_logs_driver_id_idx').on(table.driverId),
    index('location_logs_timestamp_idx').on(table.timestamp),
  ],
);
