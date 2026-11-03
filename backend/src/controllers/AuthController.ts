import { Context } from 'hono';
import { AuthService } from '../services/AuthService.js';
import { AppEnv } from '../types/hono.js';
import { parseJsonBody } from '../utils/validation.js';

export class AuthController {
  private readonly authService: AuthService;

  public constructor(authService: AuthService) {
    this.authService = authService;
  }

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

  public me = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    return c.json({ data: this.authService.getCurrentProfile(actor) }, 200);
  };
}
