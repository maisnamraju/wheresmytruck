import { pgTable, uuid, varchar, timestamp, index } from 'drizzle-orm/pg-core';
import { organizations } from './organizations';
import { vehicles } from './vehicles';
import { users } from './users';
import { deliveryOrders } from './delivery-orders';

export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripCode: varchar('trip_code', { length: 50 }).unique().notNull(), // TRIP-{YYYYMMDD}{SEQ}
    transporterOrgId: uuid('transporter_org_id')
      .references(() => organizations.id)
      .notNull(),
    vehicleId: uuid('vehicle_id').references(() => vehicles.id),
    driverId: uuid('driver_id').references(() => users.id),
    driverPhone: varchar('driver_phone', { length: 20 }),
    status: varchar('status', { length: 30 }).notNull().default('planned'), // 'planned' | 'in_transit' | 'arrived' | 'completed' | 'cancelled'
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('trips_transporter_org_id_idx').on(table.transporterOrgId),
    index('trips_vehicle_id_idx').on(table.vehicleId),
    index('trips_status_idx').on(table.status),
  ],
);

export const tripOrders = pgTable(
  'trip_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .references(() => trips.id)
      .notNull(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),
  },
  (table) => [
    index('trip_orders_trip_id_idx').on(table.tripId),
    index('trip_orders_delivery_order_id_idx').on(table.deliveryOrderId),
  ],
);
