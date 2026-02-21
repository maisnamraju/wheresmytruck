import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { db } from './index';

await migrate(db, { migrationsFolder: './src/migrations' });
console.log('Migrations complete');
process.exit(0);
