import { Hono, MiddlewareHandler } from 'hono';
import { AuthController } from '../controllers/AuthController.js';
import { AppEnv } from '../types/hono.js';

/** Khai báo nhóm route xác thực tài khoản `/api/auth/*`. */
export function createAuthRoutes(
  authController: AuthController,
  authMiddleware: MiddlewareHandler<AppEnv>,
): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  router.post('/register', authController.register);
  router.post('/login', authController.login);
  router.get('/me', authMiddleware, authController.me);
  return router;
}
