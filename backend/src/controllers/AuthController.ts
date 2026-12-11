import { Context } from 'hono';
import { AuthService } from '../services/AuthService.js';
import { AppEnv } from '../types/hono.js';
import { parseJsonBody } from '../utils/validation.js';

/**
 * Controller xử lý các endpoint xác thực (`/api/auth/register`, `/login`, `/me`).
 */
export class AuthController {
  private readonly authService: AuthService;

  /**
   * Khởi tạo AuthController với AuthService được inject tường minh.
   */
  public constructor(authService: AuthService) {
    this.authService = authService;
  }

  /** POST /api/auth/register — Đăng ký tài khoản Khách hàng mới. */
  public register = async (c: Context) => {
    const body = await parseJsonBody<{
      fullName?: unknown;
      email?: unknown;
      password?: unknown;
    }>(c);
    const result = await this.authService.registerCustomer({
      fullName: body.fullName,
      email: body.email,
      password: body.password,
    });
    return c.json({ data: result }, 201);
  };

  /** POST /api/auth/login — Đăng nhập hệ thống và cấp phát JWT. */
  public login = async (c: Context) => {
    const body = await parseJsonBody<{
      email?: unknown;
      password?: unknown;
    }>(c);
    const result = await this.authService.login({
      email: body.email,
      password: body.password,
    });
    return c.json({ data: result }, 200);
  };

  /** GET /api/auth/me — Lấy thông tin tài khoản hiện tại từ JWT token. */
  public me = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    return c.json({ data: this.authService.getCurrentProfile(actor) }, 200);
  };
}
