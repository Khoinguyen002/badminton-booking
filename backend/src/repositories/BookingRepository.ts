import pg from 'pg';
import { Booking, BookingProps } from '../domain/entities/Booking.js';
import { Court, CourtStatus } from '../domain/entities/Court.js';
import { ConflictError, NotFoundError } from '../domain/errors/DomainError.js';
import { BookingStatus } from '../domain/states/BookingState.js';
import { BaseRepository } from './BaseRepository.js';

/** Dữ liệu đầu vào để tạo một đơn đặt sân kèm danh sách khung giờ. */
export interface CreateBookingRecordInput {
  userId: number;
  courtId: number;
  bookingDate: string;
  slotHours: number[];
}

/** DTO trả về cho danh sách đơn đặt sân (đã JOIN thông tin Điểm sân, Sân và Khách hàng). */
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

/**
 * Repository quản lý truy vấn PostgreSQL cho bảng `bookings` và `booking_slots`.
 * Kế thừa `BaseRepository` để sử dụng cơ chế transaction ACID (`withTransaction`).
 */
export class BookingRepository extends BaseRepository {
  private static readonly PG_UNIQUE_VIOLATION = '23505';

  /**
   * Khởi tạo BookingRepository với Connection Pool PostgreSQL.
   */
  public constructor(pool: pg.Pool) {
    super(pool);
  }

  /**
   * Tạo một đơn đặt sân đơn lẻ kèm các khung giờ trong một transaction.
   */
  public async createWithSlots(
    input: CreateBookingRecordInput,
  ): Promise<Booking> {
    const created = await this.createBatchWithSlots([input]);
    return created[0];
  }

  /**
   * Tạo 1 hoặc nhiều đơn (tương ứng với nhiều sân) trong cùng 1 Transaction.
   * - Sắp xếp tăng dần theo courtId rồi theo slotHours để cố định thứ tự khóa dòng/index, giảm thiểu nguy cơ deadlock 40P01.
   * - Tối ưu chèn hàng loạt `booking_slots` bằng `UNNEST(...)` chỉ với 1 truy vấn SQL cho mỗi đơn.
   * - Bắt lỗi PostgreSQL `23505` (Partial Unique Index `uniq_active_court_slot`) để báo xung đột lịch 409.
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

          // Khóa chia sẻ dòng sân để ngăn đổi trạng thái MAINTENANCE song song khi đang đặt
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
          const slotPricesForInsert = sortedSlots.map((hour) =>
            court.getPriceForHour(hour),
          );

          // Chèn hàng loạt các slot trong 1 câu lệnh SQL thay vì lặp N lần qua mạng
          await client.query(
            `INSERT INTO booking_slots (booking_id, court_id, booking_date, slot_hour, slot_price, is_active)
             SELECT $1, $2, $3, slot_hour, slot_price, true
             FROM UNNEST($4::smallint[], $5::int[]) AS t(slot_hour, slot_price)`,
            [
              bookingRow.id,
              item.courtId,
              item.bookingDate,
              sortedSlots,
              slotPricesForInsert,
            ],
          );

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

  /**
   * Cập nhật trạng thái đơn đặt sân trong Transaction với khóa bi quan (`FOR UPDATE`).
   * Nếu đơn chuyển sang `CANCELLED`, giải phóng toàn bộ slot (`is_active = false`) để người khác đặt lại.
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

  /**
   * Lấy danh sách đơn đặt sân của một khách hàng cụ thể (có thể lọc theo ngày).
   */
  public async findByUserId(
    userId: number,
    date?: string,
  ): Promise<BookingListItemDto[]> {
    const params: unknown[] = [userId];
    const conditions = ['b.user_id = $1'];
    if (date) {
      params.push(date);
      conditions.push(`b.booking_date = $${params.length}`);
    }
    return this.queryBookingList(`WHERE ${conditions.join(' AND ')}`, params);
  }

  /**
   * Lấy toàn bộ đơn đặt sân trong hệ thống cho Quản lý sân (có thể lọc theo ngày).
   */
  public async findAll(date?: string): Promise<BookingListItemDto[]> {
    const params: unknown[] = [];
    let whereClause = '';
    if (date) {
      params.push(date);
      whereClause = 'WHERE b.booking_date = $1';
    }
    return this.queryBookingList(whereClause, params);
  }

  /**
   * Truy vấn chung dùng để lấy danh sách đơn kèm thông tin Điểm sân, Sân, Khách hàng và mảng khung giờ.
   */
  private async queryBookingList(
    whereClause: string,
    params: unknown[],
  ): Promise<BookingListItemDto[]> {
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

  /**
   * Ánh xạ bản ghi JOIN từ PostgreSQL thành thực thể Booking và DTO hiển thị.
   */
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
