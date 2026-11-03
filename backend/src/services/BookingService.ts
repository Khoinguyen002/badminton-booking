import { Booking } from '../domain/entities/Booking.js';
import { User } from '../domain/entities/User.js';
import { ValidationError } from '../domain/errors/DomainError.js';
import {
  BookingListItemDto,
  BookingRepository,
} from '../repositories/BookingRepository.js';
import { assertValidCalendarDate } from '../utils/validation.js';

export type BookingAction = 'CONFIRM' | 'COMPLETE' | 'CANCEL';

export class BookingService {
  private readonly bookingRepository: BookingRepository;

  public constructor(bookingRepository: BookingRepository) {
    this.bookingRepository = bookingRepository;
  }

  public async createBooking(
    actor: User,
    input: {
      courtId: unknown;
      bookingDate: unknown;
      slotHours: unknown;
    },
  ): Promise<Booking> {
    actor.assertCanCreateBooking();

    // Khởi tạo nháp Booking để thực thi toàn bộ kiểm tra miền giá trị & thời gian trước khi mở Transaction
    const draft = new Booking({
      id: 0,
      userId: actor.id,
      courtId: input.courtId as number,
      bookingDate: input.bookingDate as string,
      slotHours: input.slotHours as number[],
      totalPrice: 0,
      status: 'PENDING',
    });
    draft.assertStartInFuture(new Date());

    return this.bookingRepository.createWithSlots({
      userId: actor.id,
      courtId: draft.courtId,
      bookingDate: draft.bookingDate,
      slotHours: [...draft.slotHours],
    });
  }

  public async listBookings(
    actor: User,
    rawDate?: string,
  ): Promise<BookingListItemDto[]> {
    const trimmedDate = rawDate?.trim();
    const validDate = trimmedDate
      ? assertValidCalendarDate(trimmedDate, 'Ngày lọc đơn')
      : undefined;

    if (actor.canManageAllBookings()) {
      return this.bookingRepository.findAll(validDate);
    }

    return this.bookingRepository.findByUserId(actor.id, validDate);
  }

  public async changeStatus(
    actor: User,
    bookingId: number,
    rawAction: unknown,
  ): Promise<Booking> {
    if (
      rawAction !== 'CONFIRM' &&
      rawAction !== 'COMPLETE' &&
      rawAction !== 'CANCEL'
    ) {
      throw new ValidationError(
        'Thao tác cập nhật đơn chỉ nhận CONFIRM, COMPLETE hoặc CANCEL.',
      );
    }

    return this.bookingRepository.transactionalUpdateStatus(
      bookingId,
      (booking) => {
        switch (rawAction) {
          case 'CONFIRM':
            actor.assertCanConfirmBooking();
            booking.confirm();
            break;
          case 'COMPLETE':
            actor.assertCanCompleteBooking();
            booking.complete();
            break;
          case 'CANCEL':
            actor.assertCanCancelBooking(booking, new Date());
            booking.cancel();
            break;
        }
      },
    );
  }
}
