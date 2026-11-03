import pg from 'pg';
import { Booking, BookingProps } from '../domain/entities/Booking.js';
import { Court, CourtStatus } from '../domain/entities/Court.js';
import { ConflictError, NotFoundError } from '../domain/errors/DomainError.js';
import { BookingStatus } from '../domain/states/BookingState.js';
import { BaseRepository } from './BaseRepository.js';

export interface CreateBookingRecordInput {
  userId: number;
  courtId: number;
  bookingDate: string;
  slotHours: number[];
}

export interface BookingListItemDto extends BookingProps {
  courtName: string;
  customerName: string;
  customerEmail: string;
  createdAt: string;
}

interface CourtLockRow {
  id: number;
  name: string;
  price_per_hour: number;
  status: CourtStatus;
}

interface BookingLockRow {
  id: number;
  user_id: number;
  court_id: number;
  booking_date: string;
  total_price: number;
  status: BookingStatus;
}

interface BookingJoinedRow extends BookingLockRow {
  created_at: Date | string;
  court_name: string;
  customer_name: string;
  customer_email: string;
  slot_hours: number[];
}

export class BookingRepository extends BaseRepository {
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  public constructor(pool: pg.Pool) {
    super(pool);
  }

  /**
   * Tạo đơn và ghi từng khung giờ vào booking_slots trong cùng 1 Transaction.
   * - Khóa dòng sân FOR SHARE để chặn xung đột với thao tác bật MAINTENANCE.
   * - Sort tăng dần slotHours để cố định thứ tự khóa index, triệt tiêu deadlock 40P01.
   * - Nếu 2 người đặt trùng cùng lúc, Partial Unique Index (uniq_active_court_slot) sẽ ném mã 23505.
   */
  public async createWithSlots(
    input: CreateBookingRecordInput,
  ): Promise<Booking> {
    const sortedSlots = [...input.slotHours].sort((a, b) => a - b);

    try {
      return await this.withTransaction(async (client) => {
        const courtRes = await client.query<CourtLockRow>(
          'SELECT id, name, price_per_hour, status FROM courts WHERE id = $1 FOR SHARE',
          [input.courtId],
        );

        const courtRow = courtRes.rows[0];
        if (!courtRow) {
          throw new NotFoundError(`Không tìm thấy sân với mã #${input.courtId}.`);
        }

        const court = new Court({
          id: courtRow.id,
          name: courtRow.name,
          pricePerHour: courtRow.price_per_hour,
          status: courtRow.status,
        });
        court.assertBookable();

        const pricePerSlot = court.pricePerHour;
        const totalPrice = court.calculateTotal(sortedSlots.length);

        const bookingRes = await client.query<{
          id: number;
          status: BookingStatus;
        }>(
          `INSERT INTO bookings (user_id, court_id, booking_date, total_price, status)
           VALUES ($1, $2, $3, $4, 'PENDING')
           RETURNING id, status`,
          [input.userId, input.courtId, input.bookingDate, totalPrice],
        );

        const bookingRow = bookingRes.rows[0];

        for (const hour of sortedSlots) {
          await client.query(
            `INSERT INTO booking_slots (booking_id, court_id, booking_date, slot_hour, slot_price, is_active)
             VALUES ($1, $2, $3, $4, $5, true)`,
            [bookingRow.id, input.courtId, input.bookingDate, hour, pricePerSlot],
          );
        }

        return new Booking({
          id: bookingRow.id,
          userId: input.userId,
          courtId: input.courtId,
          bookingDate: input.bookingDate,
          slotHours: sortedSlots,
          totalPrice,
          status: bookingRow.status,
        });
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === BookingRepository.PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictError('Một hoặc nhiều khung giờ đã có người đặt trước.');
      }
      throw error;
    }
  }

  /**
   * Khóa dòng đơn FOR UPDATE, kiểm tra quyền + chuyển trạng thái qua State Pattern,
   * rồi cập nhật bookings và nhả booking_slots (nếu CANCELLED) trong cùng Transaction.
   */
  public async transactionalUpdateStatus(
    bookingId: number,
    mutator: (booking: Booking) => void,
  ): Promise<Booking> {
    return this.withTransaction(async (client) => {
      const bookingRes = await client.query<BookingLockRow>(
        `SELECT id, user_id, court_id, booking_date, total_price, status
         FROM bookings
         WHERE id = $1
         FOR UPDATE`,
        [bookingId],
      );

      const row = bookingRes.rows[0];
      if (!row) {
        throw new NotFoundError(`Không tìm thấy đơn đặt sân #${bookingId}.`);
      }

      const slotsRes = await client.query<{ slot_hour: number }>(
        `SELECT slot_hour
         FROM booking_slots
         WHERE booking_id = $1
         ORDER BY slot_hour ASC`,
        [bookingId],
      );

      const booking = new Booking({
        id: row.id,
        userId: row.user_id,
        courtId: row.court_id,
        bookingDate: row.booking_date,
        slotHours: slotsRes.rows.map((s) => Number(s.slot_hour)),
        totalPrice: row.total_price,
        status: row.status,
      });

      mutator(booking);

      await client.query('UPDATE bookings SET status = $1 WHERE id = $2', [
        booking.status,
        booking.id,
      ]);

      if (booking.status === 'CANCELLED') {
        await client.query(
          'UPDATE booking_slots SET is_active = false WHERE booking_id = $1',
          [booking.id],
        );
      }

      return booking;
    });
  }

  public async findByUserId(
    userId: number,
    date?: string,
  ): Promise<BookingListItemDto[]> {
    const params: unknown[] = [userId];
    const dateFilter = date ? 'AND b.booking_date = $2' : '';
    if (date) {
      params.push(date);
    }

    const result = await this.pool.query<BookingJoinedRow>(
      `SELECT
         b.id,
         b.user_id,
         b.court_id,
         b.booking_date,
         b.total_price,
         b.status,
         b.created_at,
         c.name AS court_name,
         u.full_name AS customer_name,
         u.email AS customer_email,
         ARRAY_AGG(bs.slot_hour ORDER BY bs.slot_hour ASC) AS slot_hours
       FROM bookings b
       JOIN courts c ON c.id = b.court_id
       JOIN users u ON u.id = b.user_id
       JOIN booking_slots bs ON bs.booking_id = b.id
       WHERE b.user_id = $1 ${dateFilter}
       GROUP BY b.id, c.id, u.id
       ORDER BY b.booking_date DESC, b.id DESC`,
      params,
    );

    return result.rows.map((row) => this.mapJoinedRow(row));
  }

  public async findAll(date?: string): Promise<BookingListItemDto[]> {
    const params: unknown[] = [];
    const whereClause = date ? 'WHERE b.booking_date = $1' : '';
    if (date) {
      params.push(date);
    }

    const result = await this.pool.query<BookingJoinedRow>(
      `SELECT
         b.id,
         b.user_id,
         b.court_id,
         b.booking_date,
         b.total_price,
         b.status,
         b.created_at,
         c.name AS court_name,
         u.full_name AS customer_name,
         u.email AS customer_email,
         ARRAY_AGG(bs.slot_hour ORDER BY bs.slot_hour ASC) AS slot_hours
       FROM bookings b
       JOIN courts c ON c.id = b.court_id
       JOIN users u ON u.id = b.user_id
       JOIN booking_slots bs ON bs.booking_id = b.id
       ${whereClause}
       GROUP BY b.id, c.id, u.id
       ORDER BY b.booking_date DESC, b.id DESC`,
      params,
    );

    return result.rows.map((row) => this.mapJoinedRow(row));
  }

  private mapJoinedRow(row: BookingJoinedRow): BookingListItemDto {
    const booking = new Booking({
      id: row.id,
      userId: row.user_id,
      courtId: row.court_id,
      bookingDate: row.booking_date,
      slotHours: row.slot_hours.map((hour) => Number(hour)),
      totalPrice: row.total_price,
      status: row.status,
    });

    return {
      ...booking.toJSON(),
      courtName: row.court_name,
      customerName: row.customer_name,
      customerEmail: row.customer_email,
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    };
  }
}
