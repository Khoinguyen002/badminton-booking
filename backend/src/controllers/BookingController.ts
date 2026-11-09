import { Context } from 'hono';
import { BookingService } from '../services/BookingService.js';
import { AppEnv } from '../types/hono.js';
import { parseJsonBody, parsePositiveInt } from '../utils/validation.js';

export class BookingController {
  private readonly bookingService: BookingService;

  public constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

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

  public listBookings = async (c: Context<AppEnv>) => {
    const actor = c.get('user');
    const date = c.req.query('date');
    const bookings = await this.bookingService.listBookings(actor, date);
    return c.json({ data: bookings });
  };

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
