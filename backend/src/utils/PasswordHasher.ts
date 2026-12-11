import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { ValidationError } from '../domain/errors/DomainError.js';

/** Hàm bao Promise cho `crypto.scrypt` của Node.js. */
function scryptAsync(password: string, salt: string, keyLen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLen, (err, derivedKey) => {
      if (err) {
        reject(err);
      } else {
        resolve(derivedKey);
      }
    });
  });
}

/**
 * Dịch vụ băm và xác minh mật khẩu bằng thuật toán `scrypt` kèm salt ngẫu nhiên 16 byte
 * và so sánh an toàn thời gian hằng (`timingSafeEqual`) chống timing attack.
 */
export class PasswordHasher {
  private static readonly MIN_LENGTH = 6;
  private static readonly MAX_LENGTH = 128;
  private static readonly KEY_LENGTH = 64;

  /**
   * Kiểm tra độ dài mật khẩu (6–128 ký tự) và trả về chuỗi `<saltHex>:<derivedKeyHex>`.
   */
  public async hash(plainPassword: unknown): Promise<string> {
    if (typeof plainPassword !== 'string' || plainPassword.includes('\0')) {
      throw new ValidationError('Mật khẩu không hợp lệ.');
    }

    if (
      plainPassword.length < PasswordHasher.MIN_LENGTH ||
      plainPassword.length > PasswordHasher.MAX_LENGTH
    ) {
      throw new ValidationError(
        `Mật khẩu phải có độ dài từ ${PasswordHasher.MIN_LENGTH} đến ${PasswordHasher.MAX_LENGTH} ký tự.`,
      );
    }

    const salt = randomBytes(16).toString('hex');
    const derivedKey = await scryptAsync(
      plainPassword,
      salt,
      PasswordHasher.KEY_LENGTH,
    );
    return `${salt}:${derivedKey.toString('hex')}`;
  }

  /**
   * Đối chiếu mật khẩu thô với chuỗi băm lưu trong CSDL một cách an toàn.
   */
  public async verify(plainPassword: unknown, storedHash: string): Promise<boolean> {
    if (
      typeof plainPassword !== 'string' ||
      plainPassword.includes('\0') ||
      plainPassword.length < 1 ||
      plainPassword.length > PasswordHasher.MAX_LENGTH
    ) {
      return false;
    }

    const parts = storedHash.split(':');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return false;
    }

    const [salt, keyHex] = parts;
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (storedBuf.length !== PasswordHasher.KEY_LENGTH) {
      return false;
    }

    const derivedBuf = await scryptAsync(
      plainPassword,
      salt,
      PasswordHasher.KEY_LENGTH,
    );

    if (derivedBuf.length !== storedBuf.length) {
      return false;
    }

    return timingSafeEqual(derivedBuf, storedBuf);
  }
}
