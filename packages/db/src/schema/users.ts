import { pgTable, uuid, varchar, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { organizations } from './organizations';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 255 }).unique().notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    role: varchar('role', { length: 50 }).notNull(), // 'admin' | 'sender_manager' | 'sender_assistant' | 'transporter_manager' | 'transporter_driver' | 'receiver_manager' | 'receiver_assistant'
    organizationId: uuid('organization_id').references(() => organizations.id),
    phone: varchar('phone', { length: 20 }),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('users_organization_id_idx').on(table.organizationId),
    index('users_email_idx').on(table.email),
  ],
);
