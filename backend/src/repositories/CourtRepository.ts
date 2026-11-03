import pg from 'pg';
import { Court, CourtStatus } from '../domain/entities/Court.js';
import { BaseRepository } from './BaseRepository.js';

interface CourtRow {
  id: number;
  name: string;
  price_per_hour: number;
  status: CourtStatus;
}

export class CourtRepository extends BaseRepository {
  public constructor(pool: pg.Pool) {
    super(pool);
  }

  public async findAll(): Promise<Court[]> {
    const result = await this.pool.query<CourtRow>(
      'SELECT id, name, price_per_hour, status FROM courts ORDER BY id ASC',
    );
    return result.rows.map((row) => this.mapRowToEntity(row));
  }

  public async findById(id: number): Promise<Court | null> {
    const result = await this.pool.query<CourtRow>(
      'SELECT id, name, price_per_hour, status FROM courts WHERE id = $1',
      [id],
    );
    const row = result.rows[0];
    return row ? this.mapRowToEntity(row) : null;
  }

  private mapRowToEntity(row: CourtRow): Court {
    return new Court({
      id: row.id,
      name: row.name,
      pricePerHour: row.price_per_hour,
      status: row.status,
    });
  }
}
