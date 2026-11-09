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
  clusterId: number;
  clusterName: string;
  clusterAddress: string;
  courtName: string;
  locationDetail: string;
  customerName: string;
  customerEmail: string;
  createdAt: string;
}

interface CourtLockRow {
  id: number;
  cluster_id: number;
  name: string;
  location_detail: string;
  price_per_hour: number;
  slot_prices: Record<string, number> | null;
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
  cluster_id: number;
  cluster_name: string;
  cluster_address: string;
  court_name: string;
  location_detail: string;
  customer_name: string;
  customer_email: string;
  slot_hours: number[];
}

export class BookingRepository extends BaseRepository {
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  public constructor(pool: pg.Pool) {
    super(pool);
  }

  public async createWithSlots(
    input: CreateBookingRecordInput,
  ): Promise<Booking> {
    const created = await this.createBatchWithSlots([input]);
    return created[0];
  }

  /**
   * Tạo 1 hoặc nhiều đơn (tương ứng với nhiều sân) trong cùng 1 Transaction.
   * - Sắp xếp tăng dần theo courtId rồi theo slotHours để cố định thứ tự khóa dòng/index, triệt tiêu deadlock 40P01.
   * - Mỗi khung giờ ghi đúng slot_price theo cấu hình giá khung giờ của sân.
   */
  public async createBatchWithSlots(
    inputs: CreateBookingRecordInput[],
  ): Promise<Booking[]> {
    const sortedInputs = [...inputs].sort((a, b) => a.courtId - b.courtId);

    try {
      return await this.withTransaction(async (client) => {
        const createdBookings: Booking[] = [];

        for (const item of sortedInputs) {
          const sortedSlots = [...item.slotHours].sort((a, b) => a - b);

          const courtRes = await client.query<CourtLockRow>(
            `SELECT id, cluster_id, name, location_detail, price_per_hour, slot_prices, status
             FROM courts
             WHERE id = $1
             FOR SHARE`,
            [item.courtId],
          );

          const courtRow = courtRes.rows[0];
          if (!courtRow) {
            throw new NotFoundError(
              `Không tìm thấy sân với mã #${item.courtId}.`,
            );
          }

          const court = new Court({
            id: courtRow.id,
            clusterId: courtRow.cluster_id,
            name: courtRow.name,
            locationDetail: courtRow.location_detail,
            pricePerHour: courtRow.price_per_hour,
            slotPrices: courtRow.slot_prices,
            status: courtRow.status,
          });
          court.assertBookable();

          const totalPrice = court.calculateTotalForHours(sortedSlots);

          const bookingRes = await client.query<{
            id: number;
            status: BookingStatus;
          }>(
            `INSERT INTO bookings (user_id, court_id, booking_date, total_price, status)
             VALUES ($1, $2, $3, $4, 'PENDING')
             RETURNING id, status`,
            [item.userId, item.courtId, item.bookingDate, totalPrice],
          );

          const bookingRow = bookingRes.rows[0];

          for (const hour of sortedSlots) {
            const slotPrice = court.getPriceForHour(hour);
            await client.query(
              `INSERT INTO booking_slots (booking_id, court_id, booking_date, slot_hour, slot_price, is_active)
               VALUES ($1, $2, $3, $4, $5, true)`,
              [bookingRow.id, item.courtId, item.bookingDate, hour, slotPrice],
            );
          }

          createdBookings.push(
            new Booking({
              id: bookingRow.id,
              userId: item.userId,
              courtId: item.courtId,
              bookingDate: item.bookingDate,
              slotHours: sortedSlots,
              totalPrice,
              status: bookingRow.status,
            }),
          );
        }

        return createdBookings;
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
         cc.id AS cluster_id,
         cc.name AS cluster_name,
         cc.address AS cluster_address,
         c.name AS court_name,
         c.location_detail,
         u.full_name AS customer_name,
         u.email AS customer_email,
         ARRAY_AGG(bs.slot_hour ORDER BY bs.slot_hour ASC) AS slot_hours
       FROM bookings b
       JOIN courts c ON c.id = b.court_id
       JOIN court_clusters cc ON cc.id = c.cluster_id
       JOIN users u ON u.id = b.user_id
       JOIN booking_slots bs ON bs.booking_id = b.id
       WHERE b.user_id = $1 ${dateFilter}
       GROUP BY b.id, c.id, cc.id, u.id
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
         cc.id AS cluster_id,
         cc.name AS cluster_name,
         cc.address AS cluster_address,
         c.name AS court_name,
         c.location_detail,
         u.full_name AS customer_name,
         u.email AS customer_email,
         ARRAY_AGG(bs.slot_hour ORDER BY bs.slot_hour ASC) AS slot_hours
       FROM bookings b
       JOIN courts c ON c.id = b.court_id
       JOIN court_clusters cc ON cc.id = c.cluster_id
       JOIN users u ON u.id = b.user_id
       JOIN booking_slots bs ON bs.booking_id = b.id
       ${whereClause}
       GROUP BY b.id, c.id, cc.id, u.id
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
      clusterId: row.cluster_id,
      clusterName: row.cluster_name,
      clusterAddress: row.cluster_address,
      courtName: row.court_name,
      locationDetail: row.location_detail,
      customerName: row.customer_name,
      customerEmail: row.customer_email,
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    };
  }
}
