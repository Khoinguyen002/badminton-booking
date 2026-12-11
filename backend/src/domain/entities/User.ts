import { ForbiddenError, ValidationError } from '../errors/DomainError.js';
import { PasswordHasher } from '../../utils/PasswordHasher.js';
import { assertSafeString } from '../../utils/validation.js';
import { Booking } from './Booking.js';

/** Vai trò người dùng trong hệ thống: Khách hàng hoặc Quản lý sân. */
export type UserRole = 'CUSTOMER' | 'ADMIN';

/** Thuộc tính khởi tạo thực thể User. */
export interface UserProps {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
}

/** Hồ sơ công khai của người dùng trả về qua API (ẩn passwordHash). */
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
 *   thay vì rải các câu lệnh `if (user.role === 'ADMIN')` ở tầng Service.
 */
export abstract class User {
  public readonly id: number;
  public readonly fullName: string;
  public readonly email: string;
  protected readonly passwordHash: string;

  public abstract readonly role: UserRole;

  /**
   * Kiểm tra tính hợp lệ của họ tên, email, mã băm mật khẩu khi khởi tạo User.
   */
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

  /**
   * Đối chiếu mật khẩu thô người dùng nhập với chuỗi băm đã lưu thông qua `PasswordHasher`.
   */
  public async verifyPassword(
    plainPassword: unknown,
    hasher: PasswordHasher,
  ): Promise<boolean> {
    return hasher.verify(plainPassword, this.passwordHash);
  }

  /** Cho biết người dùng có quyền quản lý Điểm sân và Sân hay không. */
  public abstract canManageCourts(): boolean;
  /** Cho biết người dùng có quyền xem toàn bộ đơn đặt sân trong hệ thống hay không. */
  public abstract canManageAllBookings(): boolean;
  /** Khẳng định quyền quản trị Điểm sân/Sân; ném `ForbiddenError` nếu không đủ quyền. */
  public abstract assertCanManageCourts(): void;
  /** Khẳng định quyền tạo đơn đặt sân mới. */
  public abstract assertCanCreateBooking(): void;
  /** Khẳng định quyền xác nhận (duyệt) đơn đặt sân. */
  public abstract assertCanConfirmBooking(): void;
  /** Khẳng định quyền đánh dấu hoàn thành đơn đặt sân. */
  public abstract assertCanCompleteBooking(): void;
  /** Khẳng định quyền hủy đơn đặt sân theo quy tắc của từng vai trò tại thời điểm `now`. */
  public abstract assertCanCancelBooking(booking: Booking, now: Date): void;

  /**
   * Chuyển thực thể thành DTO hồ sơ công khai (loại bỏ trường bảo mật `passwordHash`).
   */
  public toPublicProfile(): PublicUserProfile {
    return {
      id: this.id,
      fullName: this.fullName,
      email: this.email,
      role: this.role,
    };
  }

  /** Chuẩn hóa JSON trả về khi serialize đối tượng User. */
  public toJSON(): PublicUserProfile {
    return this.toPublicProfile();
  }
}

/**
 * Phân lớp Khách hàng (`CUSTOMER`):
 * - Được phép đặt sân và tự hủy đơn của chính mình trước thời điểm bắt đầu chơi.
 * - Không có quyền quản lý Điểm sân/Sân hay duyệt đơn của người khác.
 */
export class Customer extends User {
  public override readonly role: UserRole = 'CUSTOMER';

  /** Khởi tạo đối tượng Khách hàng từ thuộc tính người dùng. */
  public constructor(props: UserProps) {
    super(props);
  }

  /** Khách hàng không có quyền quản lý Điểm sân và Sân. */
  public override canManageCourts(): boolean {
    return false;
  }

  /** Khách hàng chỉ xem được đơn đặt sân của chính mình. */
  public override canManageAllBookings(): boolean {
    return false;
  }

  /** Chặn Khách hàng thêm hoặc chỉnh sửa Điểm sân/Sân (`ForbiddenError`). */
  public override assertCanManageCourts(): void {
    throw new ForbiddenError('Chỉ Quản lý sân mới có quyền thêm hoặc cập nhật sân.');
  }

  /** Cho phép Khách hàng thực hiện đặt sân. */
  public override assertCanCreateBooking(): void {
    // Customer được phép đặt sân
  }

  /** Chặn Khách hàng tự xác nhận đơn đặt sân (`ForbiddenError`). */
  public override assertCanConfirmBooking(): void {
    throw new ForbiddenError('Chỉ Quản lý sân mới có quyền xác nhận đơn đặt sân.');
  }

  /** Chặn Khách hàng tự đánh dấu hoàn thành đơn đặt sân (`ForbiddenError`). */
  public override assertCanCompleteBooking(): void {
    throw new ForbiddenError('Chỉ Quản lý sân mới có quyền hoàn thành đơn đặt sân.');
  }

  /**
   * Khách hàng chỉ được hủy đơn do chính mình đặt và phải thực hiện trước giờ chơi sớm nhất.
   */
  public override assertCanCancelBooking(booking: Booking, now: Date): void {
    if (booking.userId !== this.id) {
      throw new ForbiddenError('Bạn chỉ được phép hủy đơn đặt sân của chính mình.');
    }

    if (now >= booking.getEarliestSlotStart()) {
      throw new ValidationError('Không thể hủy đơn khi đã tới hoặc qua giờ bắt đầu chơi.');
    }
  }
}

/**
 * Phân lớp Quản lý sân (`ADMIN`):
 * - Toàn quyền quản lý Điểm sân, Sân, bảng giá khung giờ và duyệt/hoàn thành/hủy mọi đơn đặt sân.
 * - Không dùng tài khoản vận hành để tạo đơn đặt sân cá nhân.
 */
export class Admin extends User {
  public override readonly role: UserRole = 'ADMIN';

  /** Khởi tạo đối tượng Quản lý sân từ thuộc tính người dùng. */
  public constructor(props: UserProps) {
    super(props);
  }

  /** Quản lý sân có toàn quyền quản trị Điểm sân và Sân. */
  public override canManageCourts(): boolean {
    return true;
  }

  /** Quản lý sân được phép xem và quản trị toàn bộ đơn đặt sân trong hệ thống. */
  public override canManageAllBookings(): boolean {
    return true;
  }

  /** Cho phép Quản lý sân thực hiện thao tác CRUD Điểm sân và Sân. */
  public override assertCanManageCourts(): void {
    // Admin được quyền quản lý sân
  }

  /** Không cho phép tài khoản Quản lý sân đặt sân cá nhân nhằm tách biệt vai trò vận hành. */
  public override assertCanCreateBooking(): void {
    throw new ForbiddenError(
      'Tài khoản Quản lý sân dùng để vận hành hệ thống, không dùng để đặt sân cá nhân.',
    );
  }

  /** Cho phép Quản lý sân xác nhận (duyệt) đơn đặt sân. */
  public override assertCanConfirmBooking(): void {
    // Admin được quyền xác nhận đơn
  }

  /** Cho phép Quản lý sân đánh dấu hoàn thành đơn đặt sân. */
  public override assertCanCompleteBooking(): void {
    // Admin được quyền hoàn thành đơn
  }

  /** Cho phép Quản lý sân chủ động hủy mọi đơn (trạng thái hợp lệ do BookingState kiểm soát). */
  public override assertCanCancelBooking(_booking: Booking, _now: Date): void {
    // Admin được quyền chủ động hủy đơn vi phạm (ràng buộc trạng thái đơn vẫn do BookingState kiểm soát)
  }
}

/**
 * Factory Method tạo đúng thể hiện `Admin` hoặc `Customer` dựa trên trường `role`.
 */
export class UserFactory {
  /** Khởi tạo đối tượng User đa hình tương ứng với vai trò. */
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
