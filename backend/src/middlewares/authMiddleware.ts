import { MiddlewareHandler } from 'hono';
import { UnauthorizedError } from '../domain/errors/DomainError.js';
import { UserRepository } from '../repositories/UserRepository.js';
import { AppEnv } from '../types/hono.js';
import { JwtTokenService } from '../utils/JwtTokenService.js';

/**
 * Tạo Middleware xác thực JWT cho các route được bảo vệ.
 * Trích xuất Bearer token từ header `Authorization`, giải mã claims,
 * nạp thực thể `User` đa hình (`Customer`/`Admin`) từ CSDL và gắn vào Hono Context (`c.set('user', user)`).
 */
export function createAuthMiddleware(
  jwtTokenService: JwtTokenService,
  userRepository: UserRepository,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Vui lòng đăng nhập để tiếp tục.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedError('Token xác thực không hợp lệ.');
    }

    const claims = await jwtTokenService.verifyToken(token);
    const user = await userRepository.findById(claims.userId);
    if (!user) {
      throw new UnauthorizedError('Tài khoản không tồn tại hoặc phiên đã hết hạn.');
    }

    c.set('user', user);
    await next();
  };
}
