import { ForbiddenError, ValidationError } from '../errors/DomainError.js';
import { Booking } from './Booking.js';

export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface UserProps {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
}

/**
 * Lớp trừu tượng User định nghĩa hành vi phân quyền theo Đa hình (Polymorphism):
 * - Customer và Admin kế thừa User, override quy tắc hủy đơn và quyền quản trị
 *   thay vì rải các câu lệnh if (user.role === 'ADMIN') ở tầng Service.
 */
export abstract class User {
  public readonly id: number;
  public readonly fullName: string;
  public readonly email: string;
  protected readonly passwordHash: string;

  public abstract readonly role: UserRole;

  protected constructor(props: UserProps) {
    this.id = props.id;
    this.fullName = props.fullName.trim();
    this.email = props.email.trim().toLowerCase();
    this.passwordHash = props.passwordHash;
  }

  public abstract canManageCourts(): boolean;
  public abstract canManageAllBookings(): boolean;
  public abstract assertCanCancelBooking(booking: Booking, now: Date): void;

  public toPublicProfile() {
    return {
      id: this.id,
      fullName: this.fullName,
      email: this.email,
      role: this.role,
    };
  }
}

export class Customer extends User {
  public override readonly role: UserRole = 'CUSTOMER';

  public constructor(props: UserProps) {
    super(props);
  }

  public override canManageCourts(): boolean {
    return false;
  }

  public override canManageAllBookings(): boolean {
    return false;
  }

  public override assertCanCancelBooking(booking: Booking, now: Date): void {
    if (booking.userId !== this.id) {
      throw new ForbiddenError('Bạn chỉ được phép hủy đơn đặt sân của chính mình.');
    }

    if (now >= booking.getEarliestSlotStart()) {
      throw new ValidationError('Không thể hủy đơn khi đã tới hoặc qua giờ bắt đầu chơi.');
    }
  }
}

export class Admin extends User {
  public override readonly role: UserRole = 'ADMIN';

  public constructor(props: UserProps) {
    super(props);
  }

  public override canManageCourts(): boolean {
    return true;
  }

  public override canManageAllBookings(): boolean {
    return true;
  }

  public override assertCanCancelBooking(_booking: Booking, _now: Date): void {
    // Admin được quyền chủ động hủy đơn vi phạm (ràng buộc trạng thái đơn vẫn do BookingState kiểm soát)
  }
}

export class UserFactory {
  public static create(props: UserProps & { role: UserRole }): User {
    switch (props.role) {
      case 'ADMIN':
        return new Admin(props);
      case 'CUSTOMER':
        return new Customer(props);
    }
  }
}
