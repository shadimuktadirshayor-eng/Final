import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const adminUser = process.env.SQL_ADMIN_USER;
const adminPassword = process.env.SQL_ADMIN_PASSWORD;
const databaseUrl = process.env.DATABASE_URL?.trim();

const dbCredentials =
  sqlHost && sqlDbName && adminUser && adminPassword
    ? {
        host: sqlHost,
        user: adminUser,
        password: adminPassword,
        database: sqlDbName,
        ssl: false as const,
      }
    : (() => {
        if (!databaseUrl) {
          throw new Error(
            'Either DATABASE_URL or SQL_HOST/SQL_DB_NAME/SQL_ADMIN_USER/SQL_ADMIN_PASSWORD must be set.'
          );
        }
        return { url: databaseUrl };
      })();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});
