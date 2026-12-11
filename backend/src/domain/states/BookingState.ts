import { ValidationError } from '../errors/DomainError.js';

/** Các trạng thái hợp lệ trong vòng đời đơn đặt sân. */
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

  /** Chuyển sang trạng thái `CONFIRMED`; mặc định ném lỗi nếu trạng thái hiện tại không hợp lệ. */
  public confirm(): BookingState {
    throw new ValidationError(
      `Không thể xác nhận đơn đang ở trạng thái ${this.status}.`,
    );
  }

  /** Chuyển sang trạng thái `COMPLETED`; mặc định ném lỗi nếu trạng thái hiện tại không hợp lệ. */
  public complete(): BookingState {
    throw new ValidationError(
      `Không thể hoàn thành đơn đang ở trạng thái ${this.status}.`,
    );
  }

  /** Chuyển sang trạng thái `CANCELLED`; mặc định ném lỗi nếu trạng thái hiện tại không hợp lệ. */
  public cancel(): BookingState {
    throw new ValidationError(
      `Không thể hủy đơn đang ở trạng thái ${this.status}.`,
    );
  }
}

/** Trạng thái Chờ xác nhận (`PENDING`): cho phép xác nhận hoặc hủy đơn. */
export class PendingState extends BookingState {
  public override readonly status: BookingStatus = 'PENDING';

  /** Chuyển đơn từ `PENDING` sang `CONFIRMED`. */
  public override confirm(): BookingState {
    return new ConfirmedState();
  }

  /** Chuyển đơn từ `PENDING` sang `CANCELLED`. */
  public override cancel(): BookingState {
    return new CancelledState();
  }
}

/** Trạng thái Đã xác nhận (`CONFIRMED`): cho phép đánh dấu hoàn thành hoặc hủy đơn. */
export class ConfirmedState extends BookingState {
  public override readonly status: BookingStatus = 'CONFIRMED';

  /** Chuyển đơn từ `CONFIRMED` sang `COMPLETED`. */
  public override complete(): BookingState {
    return new CompletedState();
  }

  /** Chuyển đơn từ `CONFIRMED` sang `CANCELLED`. */
  public override cancel(): BookingState {
    return new CancelledState();
  }
}

/** Trạng thái Hoàn thành (`COMPLETED`): trạng thái kết thúc, không thể chuyển tiếp. */
export class CompletedState extends BookingState {
  public override readonly status: BookingStatus = 'COMPLETED';
}

/** Trạng thái Đã hủy (`CANCELLED`): trạng thái kết thúc, không thể chuyển tiếp. */
export class CancelledState extends BookingState {
  public override readonly status: BookingStatus = 'CANCELLED';
}

/** Factory chuyển chuỗi trạng thái từ CSDL thành đối tượng `BookingState` tương ứng. */
export class BookingStateFactory {
  /** Khởi tạo đối tượng trạng thái từ giá trị `BookingStatus`. */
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
