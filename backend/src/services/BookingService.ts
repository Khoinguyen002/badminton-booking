import { Booking } from '../domain/entities/Booking.js';
import { User } from '../domain/entities/User.js';
import { ValidationError } from '../domain/errors/DomainError.js';
import {
  BookingListItemDto,
  BookingRepository,
} from '../repositories/BookingRepository.js';
import { assertValidCalendarDate } from '../utils/validation.js';

/** Hành động chuyển đổi trạng thái đơn đặt sân hợp lệ. */
export type BookingAction = 'CONFIRM' | 'COMPLETE' | 'CANCEL';

/**
 * Service điều phối nghiệp vụ đặt sân và cập nhật vòng đời đơn (`PENDING` -> `CONFIRMED` -> `COMPLETED` / `CANCELLED`).
 * Toàn bộ phân quyền theo vai trò được ủy thác cho đa hình của `User` (`actor.assertCan...`).
 */
export class BookingService {
  private readonly bookingRepository: BookingRepository;

  /**
   * Khởi tạo BookingService với BookingRepository.
   */
  public constructor(bookingRepository: BookingRepository) {
    this.bookingRepository = bookingRepository;
  }

  /**
   * Tạo đơn đặt lịch cho một sân với một hoặc nhiều khung giờ trong ngày.
   */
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

  /**
   * Đặt hàng loạt nhiều sân trong cùng một ngày dưới một Database Transaction nguyên tử (all-or-nothing).
   */
  public async createBatchBookings(
    actor: User,
    input: {
      bookingDate: unknown;
      selections: unknown;
    },
  ): Promise<Booking[]> {
    actor.assertCanCreateBooking();

    if (!Array.isArray(input.selections) || input.selections.length === 0) {
      throw new ValidationError(
        'Vui lòng chọn ít nhất 1 sân và 1 khung giờ để đặt.',
      );
    }

    const now = new Date();
    const seenCourts = new Set<number>();
    const records = input.selections.map((rawItem) => {
      if (!rawItem || typeof rawItem !== 'object') {
        throw new ValidationError('Dữ liệu lựa chọn sân không hợp lệ.');
      }
      const item = rawItem as { courtId?: unknown; slotHours?: unknown };
      const draft = new Booking({
        id: 0,
        userId: actor.id,
        courtId: item.courtId as number,
        bookingDate: input.bookingDate as string,
        slotHours: item.slotHours as number[],
        totalPrice: 0,
        status: 'PENDING',
      });
      if (seenCourts.has(draft.courtId)) {
        throw new ValidationError(
          `Sân #${draft.courtId} bị lặp lại trong cùng yêu cầu đặt sân.`,
        );
      }
      seenCourts.add(draft.courtId);
      draft.assertStartInFuture(now);

      return {
        userId: actor.id,
        courtId: draft.courtId,
        bookingDate: draft.bookingDate,
        slotHours: [...draft.slotHours],
      };
    });

    return this.bookingRepository.createBatchWithSlots(records);
  }

  /**
   * Liệt kê danh sách đơn theo quyền của `actor` (Admin xem tất cả, Customer chỉ xem đơn của mình).
   */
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

  /**
   * Thực hiện chuyển đổi trạng thái đơn (`CONFIRM`, `COMPLETE`, `CANCEL`) trong Transaction khóa dòng.
   */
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
