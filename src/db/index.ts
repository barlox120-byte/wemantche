import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

let pool: Pool | null = null;
let dbInstance: NodePgDatabase<typeof schema> | null = null;

export function isPostgresConfigured(): boolean {
  return Boolean(
    (process.env.PGHOST && process.env.PGDATABASE && process.env.PGUSER) ||
      process.env.DATABASE_URL
  );
}

function resolveSslConfig(): false | { rejectUnauthorized: boolean } {
  const raw = (process.env.PGSSL || '').toLowerCase().trim();
  if (raw === 'true' || raw === 'require' || raw === '1') {
    return {
      rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false',
    };
  }
  return false;
}

export function getPool(): Pool {
  if (!isPostgresConfigured()) {
    throw new Error('PostgreSQL environment variables are not configured.');
  }
  if (!pool) {
    if (process.env.DATABASE_URL && !process.env.PGHOST) {
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: resolveSslConfig(),
        max: 10,
        connectionTimeoutMillis: 5000,
      });
    } else {
      pool = new Pool({
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT || 5432),
        database: process.env.PGDATABASE,
        user: process.env.PGUSER,
        password: process.env.PGPASSWORD || '',
        ssl: resolveSslConfig(),
        max: 10,
        connectionTimeoutMillis: 5000,
      });
    }
  }
  return pool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (!dbInstance) {
    dbInstance = drizzle(getPool(), { schema });
  }
  return dbInstance;
}
