import { pgTable, uuid, varchar, timestamp, boolean, decimal, jsonb, index } from 'drizzle-orm/pg-core';
import { trips } from './trips';
import { deliveryOrders } from './delivery-orders';
import { users } from './users';

export const deliveryStatuses = pgTable(
  'delivery_statuses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .references(() => trips.id)
      .notNull(),
    deliveryOrderId: uuid('delivery_order_id')
      .references(() => deliveryOrders.id)
      .notNull(),

    // State machine
    currentStatus: varchar('current_status', { length: 30 }).notNull().default('planned'),

    // Entrance MDC
    entranceMdcAt: timestamp('entrance_mdc_at'),
    entranceMdcBy: uuid('entrance_mdc_by').references(() => users.id),
    vehiclePlateVerified: varchar('vehicle_plate_verified', { length: 20 }),
    driverPhone: varchar('driver_phone', { length: 20 }),
    hasKtp: boolean('has_ktp'),
    hasSim: boolean('has_sim'),
    hasStnk: boolean('has_stnk'),
    hasKir: boolean('has_kir'),
    truckPhotoKey: varchar('truck_photo_key', { length: 500 }),

    // Stuffing
    stuffingStartAt: timestamp('stuffing_start_at'),
    stuffingStartBy: uuid('stuffing_start_by').references(() => users.id),
    stuffingFinishAt: timestamp('stuffing_finish_at'),
    stuffingFinishBy: uuid('stuffing_finish_by').references(() => users.id),

    // Exit MDC
    exitMdcAt: timestamp('exit_mdc_at'),
    exitMdcBy: uuid('exit_mdc_by').references(() => users.id),
    exitVolume: decimal('exit_volume', { precision: 10, scale: 2 }),
    exitVehicleNo: varchar('exit_vehicle_no', { length: 20 }),
    exitDriverPhone: varchar('exit_driver_phone', { length: 20 }),

    // Arrival at destination
    arrivalAt: timestamp('arrival_at'),
    arrivalBy: uuid('arrival_by').references(() => users.id),

    // Unloading
    unloadingStartAt: timestamp('unloading_start_at'),
    unloadingFinishAt: timestamp('unloading_finish_at'),
    unloadingBy: uuid('unloading_by').references(() => users.id),

    // Completion
    completedAt: timestamp('completed_at'),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('delivery_statuses_trip_id_idx').on(table.tripId),
    index('delivery_statuses_do_id_idx').on(table.deliveryOrderId),
    index('delivery_statuses_current_status_idx').on(table.currentStatus),
  ],
);

export const deliveryStatusLogs = pgTable(
  'delivery_status_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    deliveryStatusId: uuid('delivery_status_id')
      .references(() => deliveryStatuses.id)
      .notNull(),
    fromStatus: varchar('from_status', { length: 30 }),
    toStatus: varchar('to_status', { length: 30 }).notNull(),
    changedBy: uuid('changed_by')
      .references(() => users.id)
      .notNull(),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('delivery_status_logs_status_id_idx').on(table.deliveryStatusId),
    index('delivery_status_logs_changed_by_idx').on(table.changedBy),
  ],
);
