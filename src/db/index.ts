import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { queryEndpoint } from './connection';

const databaseUrl = process.env.DATABASE_URL;
const serverless = !!process.env.VERCEL;
if (!databaseUrl && process.env.NEXT_PHASE !== 'phase-production-build') {
  throw new Error('DATABASE_URL is required');
}
const root = globalThis as typeof globalThis & {
  __chatRequests?: Pool;
  __chatEvents?: Pool;
};

function connect(connectionString: string | undefined, max: number) {
  const pool = new Pool({
    connectionString,
    max,
    keepAlive: true,
    idleTimeoutMillis: serverless ? 3500 : 18000,
    connectionTimeoutMillis: 8000,
    allowExitOnIdle: true,
  });
  pool.on('error', () => console.error('Idle PostgreSQL connection lost'));
  return pool;
}
export const pool = (root.__chatRequests ??= connect(
  queryEndpoint(databaseUrl, serverless),
  serverless ? 2 : 10,
));
export const listener = (root.__chatEvents ??= connect(databaseUrl, 1));
export const db = drizzle(pool);
