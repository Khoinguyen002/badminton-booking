import pg from 'pg';
import { User, UserFactory, UserRole } from '../domain/entities/User.js';
import { BaseRepository } from './BaseRepository.js';

interface UserRow {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
}

export class UserRepository extends BaseRepository {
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

  public async findByEmail(email: string): Promise<User | null> {
    const result = await this.pool.query<UserRow>(
      'SELECT id, full_name, email, password_hash, role FROM users WHERE email = $1',
      [email.trim().toLowerCase()],
    );
    const row = result.rows[0];
    return row ? this.mapRowToEntity(row) : null;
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
