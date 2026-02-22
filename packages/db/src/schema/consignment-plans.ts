import { pgTable, uuid, varchar, timestamp, numeric, integer, index, jsonb } from 'drizzle-orm/pg-core';
import { plants } from './plants';
import { distributors } from './distributors';
import { users } from './users';
import { products } from './products';

export const consignmentPlans = pgTable(
  'consignment_plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planCode: varchar('plan_code', { length: 50 }).unique().notNull(),
    plantId: uuid('plant_id')
      .references(() => plants.id)
      .notNull(),
    distributorId: uuid('distributor_id')
      .references(() => distributors.id)
      .notNull(),
    category: varchar('category', { length: 20 }).notNull(),
    totalWeightKg: numeric('total_weight_kg', { precision: 12, scale: 4 }).notNull(),
    totalVolumeCbm: numeric('total_volume_cbm', { precision: 12, scale: 6 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    optimizationResult: jsonb('optimization_result'),
    createdBy: uuid('created_by')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('consignment_plans_status_idx').on(table.status),
    index('consignment_plans_plant_id_idx').on(table.plantId),
    index('consignment_plans_distributor_id_idx').on(table.distributorId),
    index('consignment_plans_created_by_idx').on(table.createdBy),
  ],
);

export const consignmentPlanItems = pgTable(
  'consignment_plan_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    consignmentPlanId: uuid('consignment_plan_id')
      .references(() => consignmentPlans.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id)
      .notNull(),
    caseQuantity: integer('case_quantity').notNull(),
    totalWeightKg: numeric('total_weight_kg', { precision: 12, scale: 4 }).notNull(),
    totalVolumeCbm: numeric('total_volume_cbm', { precision: 12, scale: 6 }).notNull(),
  },
  (table) => [
    index('consignment_plan_items_plan_id_idx').on(table.consignmentPlanId),
    index('consignment_plan_items_product_id_idx').on(table.productId),
  ],
);
