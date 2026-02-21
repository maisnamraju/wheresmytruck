import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const connectionString =
  process.env.DATABASE_URL || 'postgres://wmt:wmt_dev@localhost:5433/wmt';
const client = postgres(connectionString);
export const db = drizzle(client, { schema });

export * from './schema';
export type Database = typeof db;
