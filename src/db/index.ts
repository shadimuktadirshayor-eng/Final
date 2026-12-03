import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    // In AI Studio preview, Cloud SQL injects SQL_HOST & SQL_DB_NAME; use it when present.
    // On Vercel, Render, Neon, or standard Node hosts, use DATABASE_URL.
    if (process.env.SQL_HOST && process.env.SQL_DB_NAME) {
      global._postgresPool = new Pool({
        host: process.env.SQL_HOST,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else if (process.env.DATABASE_URL?.trim()) {
      const databaseUrl = process.env.DATABASE_URL.trim();
      const useSsl =
        process.env.DB_SSL !== 'false' &&
        !databaseUrl.includes('localhost') &&
        !databaseUrl.includes('127.0.0.1');
      global._postgresPool = new Pool({
        connectionString: databaseUrl,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else {
      throw new Error(
        'Database configuration missing. Set DATABASE_URL (for Neon/Vercel/Render) or SQL_HOST/SQL_DB_NAME.'
      );
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
