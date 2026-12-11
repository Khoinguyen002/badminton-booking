import { fileURLToPath } from 'node:url';

/** Thử nạp tệp biến môi trường `.env` tại đường dẫn tương đối; bỏ qua nếu không tồn tại. */
function tryLoadEnv(relativeUrl: string): void {
  try {
    const filePath = fileURLToPath(new URL(relativeUrl, import.meta.url));
    process.loadEnvFile(filePath);
  } catch {
    // Bỏ qua nếu file .env ở cấp đó không tồn tại
  }
}

// Ưu tiên biến môi trường truyền trực tiếp -> backend/.env -> root .env
tryLoadEnv('../../.env');
tryLoadEnv('../../../.env');

const rawPort = Number(process.env.PORT ?? 3000);

/** Đối tượng cấu hình môi trường tập trung cho Backend (PORT, DATABASE_URL, JWT_SECRET). */
export const env = {
  port: Number.isInteger(rawPort) && rawPort > 0 ? rawPort : 3000,
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5434/badminton_booking',
  jwtSecret: process.env.JWT_SECRET ?? 'badminton-dev-secret-key-2026',
} as const;
