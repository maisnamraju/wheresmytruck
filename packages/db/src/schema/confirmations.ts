import { pgTable, uuid, varchar, date, time, timestamp, boolean } from 'drizzle-orm/pg-core';
import { allocations } from './allocations';
import { users } from './users';
import { vehicles } from './vehicles';

export const confirmations = pgTable('confirmations', {
  id: uuid('id').primaryKey().defaultRandom(),
  allocationId: uuid('allocation_id')
    .references(() => allocations.id)
    .notNull()
    .unique(),
  confirmedBy: uuid('confirmed_by')
    .references(() => users.id)
    .notNull(),
  status: varchar('status', { length: 20 }).notNull(), // 'confirmed' | 'not_confirmed'
  vehicleId: uuid('vehicle_id').references(() => vehicles.id),
  vehiclePlate: varchar('vehicle_plate', { length: 20 }),
  pickupDate: date('pickup_date'),
  pickupTime: time('pickup_time'),
  etaMdc: timestamp('eta_mdc'), // ETA at MDC Cikarang
  exception: boolean('exception').default(false),
  // Sea freight specific
  closingDate: date('closing_date'),
  etdVessel: date('etd_vessel'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});
