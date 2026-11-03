import { ForbiddenError, ValidationError } from '../errors/DomainError.js';
import { PasswordHasher } from '../../utils/PasswordHasher.js';
import { assertSafeString } from '../../utils/validation.js';
import { Booking } from './Booking.js';

export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface UserProps {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
}

export interface PublicUserProfile {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Lớp trừu tượng User định nghĩa hành vi phân quyền theo Đa hình (Polymorphism):
 * - Customer và Admin kế thừa User, override quy tắc đặt/duyệt/hủy đơn và quyền quản trị
 *   thay vì rải các câu lệnh if (user.role === 'ADMIN') ở tầng Service.
 */
export abstract class User {
  public readonly id: number;
  public readonly fullName: string;
  public readonly email: string;
  protected readonly passwordHash: string;

  public abstract readonly role: UserRole;

  protected constructor(props: UserProps) {
    const cleanName = assertSafeString(props.fullName, 'Họ và tên').trim();
    if (cleanName.length < 1 || cleanName.length > 100) {
      throw new ValidationError('Họ và tên phải từ 1 đến 100 ký tự.');
    }

    const cleanEmail = assertSafeString(props.email, 'Email')
      .trim()
      .toLowerCase();
    if (
      cleanEmail.length < 3 ||
      cleanEmail.length > 150 ||
      !EMAIL_REGEX.test(cleanEmail)
    ) {
      throw new ValidationError('Địa chỉ email không hợp lệ.');
    }

    const cleanHash = assertSafeString(props.passwordHash, 'Mã băm mật khẩu');
    if (!cleanHash) {
      throw new ValidationError('Mã băm mật khẩu không được để trống.');
    }

    this.id = props.id;
    this.fullName = cleanName;
    this.email = cleanEmail;
    this.passwordHash = cleanHash;
  }

  public async verifyPassword(
    plainPassword: unknown,
    hasher: PasswordHasher,
  ): Promise<boolean> {
    return hasher.verify(plainPassword, this.passwordHash);
  }

  public abstract canManageCourts(): boolean;
  public abstract canManageAllBookings(): boolean;
  public abstract assertCanManageCourts(): void;
  public abstract assertCanCreateBooking(): void;
  public abstract assertCanConfirmBooking(): void;
  public abstract assertCanCompleteBooking(): void;
  public abstract assertCanCancelBooking(booking: Booking, now: Date): void;

  public toPublicProfile(): PublicUserProfile {
    return {
      id: this.id,
      fullName: this.fullName,
      email: this.email,
      role: this.role,
    };
  }

  public toJSON(): PublicUserProfile {
    return this.toPublicProfile();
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

  public override assertCanManageCourts(): void {
    throw new ForbiddenError('Chỉ Quản lý sân mới có quyền thêm hoặc cập nhật sân.');
  }

  public override assertCanCreateBooking(): void {
    // Customer được phép đặt sân
  }

  public override assertCanConfirmBooking(): void {
    throw new ForbiddenError('Chỉ Quản lý sân mới có quyền xác nhận đơn đặt sân.');
  }

  public override assertCanCompleteBooking(): void {
    throw new ForbiddenError('Chỉ Quản lý sân mới có quyền hoàn thành đơn đặt sân.');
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

  public override assertCanManageCourts(): void {
    // Admin được quyền quản lý sân
  }

  public override assertCanCreateBooking(): void {
    throw new ForbiddenError(
      'Tài khoản Quản lý sân dùng để vận hành hệ thống, không dùng để đặt sân cá nhân.',
    );
  }

  public override assertCanConfirmBooking(): void {
    // Admin được quyền xác nhận đơn
  }

  public override assertCanCompleteBooking(): void {
    // Admin được quyền hoàn thành đơn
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
      default:
        throw new ValidationError('Vai trò người dùng không hợp lệ.');
    }
  }
}
