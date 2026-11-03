import { fileURLToPath } from 'node:url';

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

export const env = {
  port: Number.isInteger(rawPort) && rawPort > 0 ? rawPort : 3000,
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5434/badminton_booking',
  jwtSecret: process.env.JWT_SECRET ?? 'badminton-dev-secret-key-2026',
} as const;
