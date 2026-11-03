import pg from 'pg';

const { Pool } = pg;

export function createDbPool(): pg.Pool {
  const connectionString =
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/badminton_booking';

  return new Pool({ connectionString });
}
