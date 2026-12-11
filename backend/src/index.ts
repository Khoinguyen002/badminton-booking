import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { ContentfulStatusCode } from 'hono/utils/http-status';
import { env } from './config/env.js';
import { AuthController } from './controllers/AuthController.js';
import { BookingController } from './controllers/BookingController.js';
import { CourtController } from './controllers/CourtController.js';
import { initDb } from './db/initDb.js';
import { createDbPool } from './db/pool.js';
import { DomainError } from './domain/errors/DomainError.js';
import { createAuthMiddleware } from './middlewares/authMiddleware.js';
import { BookingRepository } from './repositories/BookingRepository.js';
import { CourtRepository } from './repositories/CourtRepository.js';
import { UserRepository } from './repositories/UserRepository.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createBookingRoutes } from './routes/bookingRoutes.js';
import { createCourtRoutes } from './routes/courtRoutes.js';
import { AuthService } from './services/AuthService.js';
import { BookingService } from './services/BookingService.js';
import { CourtService } from './services/CourtService.js';
import { AppEnv } from './types/hono.js';
import { JwtTokenService } from './utils/JwtTokenService.js';
import { PasswordHasher } from './utils/PasswordHasher.js';

// 1. Khởi tạo tầng Hạ tầng (Database Pool) và Dịch vụ Tiện ích (Hashing, JWT)
const dbPool = createDbPool(env.databaseUrl);
const passwordHasher = new PasswordHasher();
const jwtTokenService = new JwtTokenService(env.jwtSecret);

// 2. Khởi tạo tầng Repository (Manual Dependency Injection với pg.Pool)
const userRepository = new UserRepository(dbPool);
const courtRepository = new CourtRepository(dbPool);
const bookingRepository = new BookingRepository(dbPool);

// 3. Khởi tạo tầng Service điều phối nghiệp vụ
const authService = new AuthService(
  userRepository,
  passwordHasher,
  jwtTokenService,
);
const courtService = new CourtService(courtRepository);
const bookingService = new BookingService(bookingRepository);

// 4. Khởi tạo tầng Controller và Middleware xác thực JWT
const authController = new AuthController(authService);
const courtController = new CourtController(courtService);
const bookingController = new BookingController(bookingService);

const authMiddleware = createAuthMiddleware(jwtTokenService, userRepository);

// 5. Khởi tạo ứng dụng Hono, gắn CORS, endpoint healthcheck và 3 nhóm route nghiệp vụ
const app = new Hono<AppEnv>();

app.use('/api/*', cors());

/** Endpoint kiểm tra trạng thái sống của máy chủ Backend (`GET /api/health`). */
app.get('/api/health', (c) => {
  return c.json({
    data: {
      status: 'ok',
      service: 'badminton-booking-backend',
      timestamp: new Date().toISOString(),
    },
  });
});

app.route('/api/auth', createAuthRoutes(authController, authMiddleware));
app.route('/api/courts', createCourtRoutes(courtController, authMiddleware));
app.route(
  '/api/bookings',
  createBookingRoutes(bookingController, authMiddleware),
);

/** Bộ xử lý lỗi tập trung: ánh xạ đa hình `DomainError` sang HTTP Status Code tương ứng. */
app.onError((err, c) => {
  if (err instanceof DomainError) {
    return c.json(
      { error: err.name, message: err.message },
      err.statusCode as ContentfulStatusCode,
    );
  }

  console.error('[UnhandledError]', err);
  return c.json(
    { error: 'InternalServerError', message: 'Đã xảy ra lỗi hệ thống.' },
    500,
  );
});

/**
 * Khởi tạo lược đồ CSDL (tự seed tài khoản Admin mẫu nếu chưa có)
 * và mở cổng HTTP lắng nghe kết nối trên `env.port`.
 */
async function bootstrap(): Promise<void> {
  await initDb(dbPool, passwordHasher);

  serve({ fetch: app.fetch, port: env.port }, (info) => {
    console.log(`Backend listening on http://localhost:${info.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[BootstrapError] Không thể khởi động Backend:', err);
  process.exit(1);
});
