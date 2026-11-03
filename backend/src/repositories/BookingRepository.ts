import pg from 'pg';
import { Booking } from '../domain/entities/Booking.js';
import { ConflictError } from '../domain/errors/DomainError.js';
import { BookingStatus } from '../domain/states/BookingState.js';
import { BaseRepository } from './BaseRepository.js';

export interface CreateBookingRecordInput {
  userId: number;
  courtId: number;
  bookingDate: string;
  slotHours: number[];
  pricePerSlot: number;
  totalPrice: number;
}

export class BookingRepository extends BaseRepository {
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  public constructor(pool: pg.Pool) {
    super(pool);
  }

  /**
   * Tạo đơn và ghi từng khung giờ vào booking_slots trong cùng 1 Transaction.
   * Nếu 2 người đặt trùng cùng lúc, Partial Unique Index (uniq_active_court_slot) sẽ ném mã 23505.
   */
  public async createWithSlots(input: CreateBookingRecordInput): Promise<Booking> {
    try {
      return await this.withTransaction(async (client) => {
        const bookingRes = await client.query<{ id: number; status: BookingStatus }>(
          `INSERT INTO bookings (user_id, court_id, booking_date, total_price, status)
           VALUES ($1, $2, $3, $4, 'PENDING')
           RETURNING id, status`,
          [input.userId, input.courtId, input.bookingDate, input.totalPrice],
        );

        const bookingRow = bookingRes.rows[0];

        for (const hour of input.slotHours) {
          await client.query(
            `INSERT INTO booking_slots (booking_id, court_id, booking_date, slot_hour, slot_price, is_active)
             VALUES ($1, $2, $3, $4, $5, true)`,
            [bookingRow.id, input.courtId, input.bookingDate, hour, input.pricePerSlot],
          );
        }

        return new Booking({
          id: bookingRow.id,
          userId: input.userId,
          courtId: input.courtId,
          bookingDate: input.bookingDate,
          slotHours: input.slotHours,
          totalPrice: input.totalPrice,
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
   * Cập nhật trạng thái đơn; nếu chuyển sang CANCELLED thì nhả slot (is_active = false)
   * để người khác có thể đặt lại khung giờ đó.
   */
  public async saveStatus(booking: Booking): Promise<void> {
    await this.withTransaction(async (client) => {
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
    });
  }
}
