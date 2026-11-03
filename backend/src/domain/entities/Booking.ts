import {
  assertValidCalendarDate,
  parsePositiveInt,
} from '../../utils/validation.js';
import { ValidationError } from '../errors/DomainError.js';
import {
  BookingState,
  BookingStateFactory,
  BookingStatus,
} from '../states/BookingState.js';

export interface BookingProps {
  id: number;
  userId: number;
  courtId: number;
  bookingDate: string; // YYYY-MM-DD
  slotHours: number[];
  totalPrice: number;
  status: BookingStatus;
}

export class Booking {
  public readonly id: number;
  public readonly userId: number;
  public readonly courtId: number;
  public readonly bookingDate: string;
  private readonly _slotHours: number[];
  public readonly totalPrice: number;
  private state: BookingState;

  public static readonly OPEN_HOUR = 6;
  public static readonly LAST_SLOT_HOUR = 21; // 21:00 - 22:00

  public constructor(props: BookingProps) {
    const validCourtId = parsePositiveInt(props.courtId, 'Mã sân');
    const validBookingDate = assertValidCalendarDate(
      props.bookingDate,
      'Ngày đặt sân',
    );

    if (!Array.isArray(props.slotHours) || props.slotHours.length === 0) {
      throw new ValidationError('Đơn đặt sân phải chọn ít nhất 1 khung giờ.');
    }

    if (
      typeof props.totalPrice !== 'number' ||
      !Number.isInteger(props.totalPrice) ||
      props.totalPrice < 0
    ) {
      throw new ValidationError('Tổng tiền đơn đặt sân không hợp lệ.');
    }

    for (const rawHour of props.slotHours) {
      if (
        typeof rawHour !== 'number' ||
        !Number.isInteger(rawHour) ||
        rawHour < Booking.OPEN_HOUR ||
        rawHour > Booking.LAST_SLOT_HOUR
      ) {
        throw new ValidationError(
          `Khung giờ ${String(rawHour)}h không hợp lệ (chỉ nhận từ ${Booking.OPEN_HOUR}h đến ${Booking.LAST_SLOT_HOUR + 1}h).`,
        );
      }
    }

    const uniqueSortedSlots = Array.from(new Set(props.slotHours)).sort(
      (a, b) => a - b,
    );
    if (uniqueSortedSlots.length !== props.slotHours.length) {
      throw new ValidationError('Danh sách khung giờ bị trùng lặp.');
    }

    this.id = props.id;
    this.userId = props.userId;
    this.courtId = validCourtId;
    this.bookingDate = validBookingDate;
    this._slotHours = uniqueSortedSlots;
    this.totalPrice = props.totalPrice;
    this.state = BookingStateFactory.fromStatus(props.status);
  }

  public get status(): BookingStatus {
    return this.state.status;
  }

  public get slotHours(): readonly number[] {
    return this._slotHours;
  }

  /**
   * Thời điểm bắt đầu khung giờ sớm nhất của đơn (theo múi giờ Việt Nam UTC+7).
   */
  public getEarliestSlotStart(): Date {
    const earliestHour = String(this._slotHours[0]).padStart(2, '0');
    return new Date(`${this.bookingDate}T${earliestHour}:00:00+07:00`);
  }

  public assertStartInFuture(now: Date): void {
    if (this.getEarliestSlotStart() <= now) {
      throw new ValidationError(
        'Không thể đặt khung giờ đã qua hoặc đang diễn ra.',
      );
    }
  }

  public confirm(): void {
    this.state = this.state.confirm();
  }

  public complete(): void {
    this.state = this.state.complete();
  }

  public cancel(): void {
    this.state = this.state.cancel();
  }

  public toJSON(): BookingProps {
    return {
      id: this.id,
      userId: this.userId,
      courtId: this.courtId,
      bookingDate: this.bookingDate,
      slotHours: [...this._slotHours],
      totalPrice: this.totalPrice,
      status: this.status,
    };
  }
}
