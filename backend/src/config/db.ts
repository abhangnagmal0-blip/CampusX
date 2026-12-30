// db.ts - one shared PostgreSQL connection pool for the whole API.
// All SQL uses parameters ($1, $2 ...) and never string concatenation, which prevents SQL injection.
import { Pool, PoolClient } from 'pg';
import { env } from './env';

const needsSsl =
  /supabase\.(com|co)/i.test(env.DATABASE_URL) || /sslmode=(require|prefer|verify-ca)/i.test(env.DATABASE_URL);

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

// Either the pool (single query) or a client inside a transaction. Repositories accept both,
// so the same function works standalone or as part of a larger transaction.
export type Db = Pool | PoolClient;

// Runs fn inside a transaction: everything commits together or is rolled back on any error.
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Runs fn inside a tenant-scoped transaction so PostgreSQL Row-Level Security (RLS)
// strictly isolates queries to institutionId (safe with connection pooling via set_config local=true).
export async function withTenantTransaction<T>(
  institutionId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  return withTransaction(async (client) => {
    await client.query("SELECT set_config('app.current_institution_id', $1, true)", [institutionId]);
    return fn(client);
  });
}
