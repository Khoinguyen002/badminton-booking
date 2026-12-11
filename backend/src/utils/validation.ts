import { Context } from 'hono';
import { ValidationError } from '../domain/errors/DomainError.js';

/** Giá trị tối đa của kiểu `INTEGER` (32-bit signed) trong PostgreSQL. */
export const INT4_MAX = 2_147_483_647;

/**
 * Kiểm tra giá trị đầu vào phải là chuỗi ký tự hợp lệ và không chứa null-byte `\0`.
 */
export function assertSafeString(value: unknown, fieldLabel: string): string {
  if (typeof value !== 'string' || value.includes('\0')) {
    throw new ValidationError(`${fieldLabel} không hợp lệ.`);
  }
  return value;
}

/**
 * Kiểm tra định dạng `YYYY-MM-DD` và xác thực ngày tồn tại thực tế trên lịch Gregorian.
 */
export function assertValidCalendarDate(
  dateStr: unknown,
  fieldLabel = 'Ngày',
): string {
  const raw = assertSafeString(dateStr, fieldLabel).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) {
    throw new ValidationError(`${fieldLabel} phải có định dạng YYYY-MM-DD.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new ValidationError(`${fieldLabel} "${raw}" không tồn tại trên lịch thực.`);
  }

  return raw;
}

/**
 * Chuyển đổi và kiểm tra giá trị phải là số nguyên dương nằm trong phạm vi `INT4` của PostgreSQL.
 */
export function parsePositiveInt(raw: unknown, fieldLabel: string): number {
  if (typeof raw === 'number') {
    if (Number.isInteger(raw) && raw >= 1 && raw <= INT4_MAX) {
      return raw;
    }
    throw new ValidationError(`${fieldLabel} phải là số nguyên dương hợp lệ.`);
  }

  if (typeof raw === 'string' && /^[1-9]\d*$/.test(raw)) {
    const parsed = Number(raw);
    if (Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= INT4_MAX) {
      return parsed;
    }
  }

  throw new ValidationError(`${fieldLabel} phải là số nguyên dương hợp lệ.`);
}

/**
 * Phân tích body JSON từ Hono Context, đảm bảo payload là một đối tượng JSON hợp lệ.
 */
export async function parseJsonBody<T = Record<string, unknown>>(
  c: Context,
): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ValidationError('Dữ liệu JSON gửi lên không đúng cú pháp.');
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ValidationError('Body dữ liệu phải là một đối tượng JSON.');
  }

  return body as T;
}
