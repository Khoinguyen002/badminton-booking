import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { PasswordHasher } from '../utils/PasswordHasher.js';

const DEFAULT_ADMIN_EMAIL = 'admin@badminton.local';
const DEFAULT_ADMIN_PASSWORD = 'admin123';
const DEFAULT_ADMIN_NAME = 'Quản lý sân';

/**
 * Khởi tạo lược đồ CSDL từ `schema.sql` (idempotent) và tạo sẵn tài khoản Quản lý sân mẫu
 * (`admin@badminton.local`) nếu chưa tồn tại trong bảng `users`.
 */
export async function initDb(
  pool: pg.Pool,
  passwordHasher: PasswordHasher,
): Promise<void> {
  const schemaUrl = new URL('./schema.sql', import.meta.url);
  const schemaSql = await readFile(schemaUrl, 'utf8');
  await pool.query(schemaSql);

  const existing = await pool.query<{ id: number }>(
    'SELECT id FROM users WHERE email = $1 LIMIT 1',
    [DEFAULT_ADMIN_EMAIL],
  );

  if (existing.rowCount === 0) {
    const passwordHash = await passwordHasher.hash(DEFAULT_ADMIN_PASSWORD);
    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'ADMIN')
       ON CONFLICT (email) DO NOTHING`,
      [DEFAULT_ADMIN_NAME, DEFAULT_ADMIN_EMAIL, passwordHash],
    );
  }
}
