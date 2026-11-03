import { ValidationError } from '../errors/DomainError.js';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

/**
 * State Pattern kiểm soát vòng đời trạng thái đơn đặt sân:
 * - PENDING   -> CONFIRMED | CANCELLED
 * - CONFIRMED -> COMPLETED | CANCELLED
 * - COMPLETED -> (kết thúc, không đổi tiếp)
 * - CANCELLED -> (kết thúc, không đổi tiếp)
 */
export abstract class BookingState {
  public abstract readonly status: BookingStatus;

  public confirm(): BookingState {
    throw new ValidationError(
      `Không thể xác nhận đơn đang ở trạng thái ${this.status}.`,
    );
  }

  public complete(): BookingState {
    throw new ValidationError(
      `Không thể hoàn thành đơn đang ở trạng thái ${this.status}.`,
    );
  }

  public cancel(): BookingState {
    throw new ValidationError(
      `Không thể hủy đơn đang ở trạng thái ${this.status}.`,
    );
  }
}

export class PendingState extends BookingState {
  public override readonly status: BookingStatus = 'PENDING';

  public override confirm(): BookingState {
    return new ConfirmedState();
  }

  public override cancel(): BookingState {
    return new CancelledState();
  }
}

export class ConfirmedState extends BookingState {
  public override readonly status: BookingStatus = 'CONFIRMED';

  public override complete(): BookingState {
    return new CompletedState();
  }

  public override cancel(): BookingState {
    return new CancelledState();
  }
}

export class CompletedState extends BookingState {
  public override readonly status: BookingStatus = 'COMPLETED';
}

export class CancelledState extends BookingState {
  public override readonly status: BookingStatus = 'CANCELLED';
}

export class BookingStateFactory {
  public static fromStatus(status: BookingStatus): BookingState {
    switch (status) {
      case 'PENDING':
        return new PendingState();
      case 'CONFIRMED':
        return new ConfirmedState();
      case 'COMPLETED':
        return new CompletedState();
      case 'CANCELLED':
        return new CancelledState();
      default:
        throw new ValidationError('Trạng thái đơn đặt sân không hợp lệ.');
    }
  }
}
