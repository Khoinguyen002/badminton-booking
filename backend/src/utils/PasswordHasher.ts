import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { ValidationError } from '../domain/errors/DomainError.js';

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

export class PasswordHasher {
  private static readonly MIN_LENGTH = 6;
  private static readonly MAX_LENGTH = 128;
  private static readonly KEY_LENGTH = 64;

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
