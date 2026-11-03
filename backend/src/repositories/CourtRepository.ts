import pg from 'pg';
import { Court, CourtStatus } from '../domain/entities/Court.js';
import { ConflictError, NotFoundError } from '../domain/errors/DomainError.js';
import { BaseRepository } from './BaseRepository.js';

interface CourtRow {
  id: number;
  name: string;
  price_per_hour: number;
  status: CourtStatus;
}

interface BookedHoursRow {
  court_id: number;
  booked_hours: number[];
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

  public async findBookedHoursByDate(
    date: string,
  ): Promise<Map<number, number[]>> {
    const result = await this.pool.query<BookedHoursRow>(
      `SELECT court_id, ARRAY_AGG(slot_hour ORDER BY slot_hour ASC) AS booked_hours
       FROM booking_slots
       WHERE booking_date = $1 AND is_active = true
       GROUP BY court_id`,
      [date],
    );

    const map = new Map<number, number[]>();
    for (const row of result.rows) {
      map.set(
        row.court_id,
        row.booked_hours.map((hour) => Number(hour)),
      );
    }
    return map;
  }

  public async create(draft: Court): Promise<Court> {
    const result = await this.pool.query<CourtRow>(
      `INSERT INTO courts (name, price_per_hour, status)
       VALUES ($1, $2, $3)
       RETURNING id, name, price_per_hour, status`,
      [draft.name, draft.pricePerHour, draft.status],
    );
    return this.mapRowToEntity(result.rows[0]);
  }

  public async update(draft: Court): Promise<Court> {
    return this.withTransaction(async (client) => {
      const existing = await client.query<CourtRow>(
        'SELECT id, name, price_per_hour, status FROM courts WHERE id = $1 FOR UPDATE',
        [draft.id],
      );
      if (existing.rowCount === 0) {
        throw new NotFoundError(`Không tìm thấy sân với mã #${draft.id}.`);
      }

      if (draft.status === 'MAINTENANCE') {
        const unfinishedBookings = await client.query(
          `SELECT 1
           FROM booking_slots bs
           JOIN bookings b ON b.id = bs.booking_id
           WHERE bs.court_id = $1
             AND bs.is_active = true
             AND b.status IN ('PENDING', 'CONFIRMED')
             AND (bs.booking_date + make_interval(hours => bs.slot_hour + 1))
                 > (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')
           LIMIT 1`,
          [draft.id],
        );

        if ((unfinishedBookings.rowCount ?? 0) > 0) {
          throw new ConflictError(
            'Không thể chuyển sân sang bảo trì khi còn đơn đặt chưa kết thúc.',
          );
        }
      }

      const updated = await client.query<CourtRow>(
        `UPDATE courts
         SET name = $1, price_per_hour = $2, status = $3
         WHERE id = $4
         RETURNING id, name, price_per_hour, status`,
        [draft.name, draft.pricePerHour, draft.status, draft.id],
      );

      return this.mapRowToEntity(updated.rows[0]);
    });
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
