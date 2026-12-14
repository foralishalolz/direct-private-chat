import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;

// Builds and type generation do not require live database credentials.
if (!databaseUrl && process.env.NEXT_PHASE !== 'phase-production-build') {
  throw new Error('DATABASE_URL is required');
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    max: process.env.VERCEL ? 4 : 10,
    idleTimeoutMillis: 18000,
    connectionTimeoutMillis: 8000,
  });

if (!globalForDb.__arenaNextJsPostgresqlPool) {
  pool.on('error', () => console.error('Idle PostgreSQL connection lost'));
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
