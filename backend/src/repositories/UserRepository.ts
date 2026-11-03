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

export interface CreateUserInput {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export class UserRepository extends BaseRepository {
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  public constructor(pool: pg.Pool) {
    super(pool);
  }

  public async findById(id: number): Promise<User | null> {
    const result = await this.pool.query<UserRow>(
      'SELECT id, full_name, email, password_hash, role FROM users WHERE id = $1',
      [id],
    );
    const row = result.rows[0];
    return row ? this.mapRowToEntity(row) : null;
  }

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
