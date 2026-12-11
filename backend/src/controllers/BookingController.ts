import { Context } from 'hono';
import { BookingService } from '../services/BookingService.js';
import { AppEnv } from '../types/hono.js';
import { parseJsonBody, parsePositiveInt } from '../utils/validation.js';

/**
 * Controller xử lý các endpoint đặt sân và quản lý đơn đặt (`/api/bookings/*`).
 */
export class BookingController {
  private readonly bookingService: BookingService;

  /**
   * Khởi tạo BookingController với BookingService được inject tường minh.
   */
  public constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

  /** POST /api/bookings — Tạo một đơn đặt sân đơn lẻ. */
  public createBooking = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const body = await parseJsonBody<{
      courtId?: unknown;
      bookingDate?: unknown;
      slotHours?: unknown;
    }>(c);

    const booking = await this.bookingService.createBooking(actor, {
      courtId: body.courtId,
      bookingDate: body.bookingDate,
      slotHours: body.slotHours,
    });

    return c.json({ data: booking.toJSON() }, 201);
  };

  /** POST /api/bookings/batch — Tạo đồng thời nhiều đơn đặt sân trong 1 giao dịch nguyên tử. */
  public createBatchBookings = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const body = await parseJsonBody<{
      bookingDate?: unknown;
      selections?: unknown;
    }>(c);

    const bookings = await this.bookingService.createBatchBookings(actor, {
      bookingDate: body.bookingDate,
      selections: body.selections,
    });

    return c.json(
      { data: bookings.map((booking) => booking.toJSON()) },
      201,
    );
  };

  /** GET /api/bookings?date=YYYY-MM-DD — Lấy danh sách đơn đặt sân theo vai trò người dùng. */
  public listBookings = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const date = c.req.query('date');
    const bookings = await this.bookingService.listBookings(actor, date);
    return c.json({ data: bookings });
  };

  /** PATCH /api/bookings/:id/status — Chuyển trạng thái đơn (CONFIRM / COMPLETE / CANCEL). */
  public changeStatus = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const bookingId = parsePositiveInt(c.req.param('id'), 'Mã đơn đặt sân');
    const body = await parseJsonBody<{ action?: unknown }>(c);

    const updated = await this.bookingService.changeStatus(
      actor,
      bookingId,
      body.action,
    );
    return c.json({ data: updated.toJSON() });
  };
}
