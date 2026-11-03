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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(props.bookingDate)) {
      throw new ValidationError('Ngày đặt sân phải có định dạng YYYY-MM-DD.');
    }
    if (props.slotHours.length === 0) {
      throw new ValidationError('Đơn đặt sân phải có ít nhất 1 khung giờ.');
    }

    const uniqueSortedSlots = Array.from(new Set(props.slotHours)).sort(
      (a, b) => a - b,
    );
    if (uniqueSortedSlots.length !== props.slotHours.length) {
      throw new ValidationError('Danh sách khung giờ bị trùng lặp.');
    }

    for (const hour of uniqueSortedSlots) {
      if (
        !Number.isInteger(hour) ||
        hour < Booking.OPEN_HOUR ||
        hour > Booking.LAST_SLOT_HOUR
      ) {
        throw new ValidationError(
          `Khung giờ ${hour}h không hợp lệ (chỉ nhận từ ${Booking.OPEN_HOUR}h đến ${Booking.LAST_SLOT_HOUR + 1}h).`,
        );
      }
    }

    this.id = props.id;
    this.userId = props.userId;
    this.courtId = props.courtId;
    this.bookingDate = props.bookingDate;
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
