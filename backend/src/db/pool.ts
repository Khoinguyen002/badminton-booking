import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

// Giữ cột DATE (OID 1082) ở nguyên chuỗi 'YYYY-MM-DD', tránh lệch 1 ngày khi ép sang Date UTC
pg.types.setTypeParser(1082, (val: string) => val);

/** Khởi tạo PostgreSQL Connection Pool dùng chung cho toàn bộ các Repository. */
export function createDbPool(connectionString = env.databaseUrl): pg.Pool {
  return new Pool({ connectionString });
}
