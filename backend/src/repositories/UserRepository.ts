import pg from 'pg';
import { User, UserFactory, UserRole } from '../domain/entities/User.js';
import { ConflictError } from '../domain/errors/DomainError.js';
import { assertSafeString } from '../utils/validation.js';
import { BaseRepository } from './BaseRepository.js';

interface UserRow {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
}

/** Dữ liệu đầu vào khi lưu tài khoản người dùng mới vào bảng `users`. */
export interface CreateUserInput {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

/**
 * Repository thao tác với bảng `users` trong PostgreSQL.
 * Sử dụng `UserFactory` để ánh xạ bản ghi SQL sang đối tượng đa hình `Customer` hoặc `Admin`.
 */
export class UserRepository extends BaseRepository {
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  /**
   * Khởi tạo UserRepository với PostgreSQL Connection Pool.
   */
  public constructor(pool: pg.Pool) {
    super(pool);
  }

  /**
   * Tìm người dùng theo mã ID; trả về `null` nếu không tồn tại.
   */
  public async findById(id: number): Promise<User | null> {
    const result = await this.pool.query<UserRow>(
      'SELECT id, full_name, email, password_hash, role FROM users WHERE id = $1',
      [id],
    );
    const row = result.rows[0];
    return row ? this.mapRowToEntity(row) : null;
  }

  /**
   * Tìm người dùng theo địa chỉ email (đã chuẩn hóa lowercase + trim).
   */
  public async findByEmail(email: unknown): Promise<User | null> {
    const normalizedEmail = assertSafeString(email, 'Email')
      .trim()
      .toLowerCase();
    const result = await this.pool.query<UserRow>(
      'SELECT id, full_name, email, password_hash, role FROM users WHERE email = $1',
      [normalizedEmail],
    );
    const row = result.rows[0];
    return row ? this.mapRowToEntity(row) : null;
  }

  /**
   * Tạo tài khoản mới sau khi kiểm tra toàn bộ ràng buộc thông qua Entity nháp (`UserFactory`).
   * Bắt mã lỗi PostgreSQL `23505` (trùng email) để trả về `ConflictError` (HTTP 409).
   */
  public async create(input: CreateUserInput): Promise<User> {
    // Khởi tạo nháp Entity để thực thi toàn bộ ràng buộc đóng gói trước khi INSERT
    const draft = UserFactory.create({
      id: 0,
      fullName: input.fullName,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
    });

    try {
      const result = await this.pool.query<UserRow>(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, full_name, email, password_hash, role`,
        [draft.fullName, draft.email, input.passwordHash, draft.role],
      );
      return this.mapRowToEntity(result.rows[0]);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === UserRepository.PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictError('Email đã được sử dụng.');
      }
      throw error;
    }
  }

  /**
   * Ánh xạ một dòng dữ liệu bảng `users` sang đúng phân lớp `Customer` hoặc `Admin`.
   */
  private mapRowToEntity(row: UserRow): User {
    return UserFactory.create({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
    });
  }
}
