import { sign, verify } from 'hono/jwt';
import { UserRole } from '../domain/entities/User.js';
import { UnauthorizedError } from '../domain/errors/DomainError.js';
import { INT4_MAX } from './validation.js';

export interface TokenClaims {
  userId: number;
  role: UserRole;
}

export class JwtTokenService {
  private readonly secret: string;
  private readonly expiresInSeconds: number;

  public constructor(secret: string, expiresInSeconds = 7 * 24 * 60 * 60) {
    this.secret = secret;
    this.expiresInSeconds = expiresInSeconds;
  }

  public async signToken(claims: TokenClaims): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    return sign(
      {
        sub: String(claims.userId),
        userId: claims.userId,
        role: claims.role,
        iat: nowSec,
        exp: nowSec + this.expiresInSeconds,
      },
      this.secret,
      'HS256',
    );
  }

  public async verifyToken(token: string): Promise<TokenClaims> {
    let payload: Record<string, unknown>;
    try {
      payload = await verify(token, this.secret, 'HS256');
    } catch {
      throw new UnauthorizedError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    }

    const userId = payload.userId;
    const role = payload.role;

    if (
      typeof userId !== 'number' ||
      !Number.isInteger(userId) ||
      userId < 1 ||
      userId > INT4_MAX ||
      (role !== 'CUSTOMER' && role !== 'ADMIN')
    ) {
      throw new UnauthorizedError('Dữ liệu định danh trong token không hợp lệ.');
    }

    return { userId, role };
  }
}
