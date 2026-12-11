/**
 * Lớp lỗi nghiệp vụ trừu tượng cơ sở (`DomainError`):
 * Cho phép Global Error Handler ở `index.ts` ánh xạ đa hình sang HTTP status code tương ứng.
 */
export abstract class DomainError extends Error {
  public abstract readonly statusCode: number;

  /** Khởi tạo lỗi nghiệp vụ và gán `name` theo tên lớp con thực tế. */
  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Lỗi dữ liệu đầu vào hoặc vi phạm quy tắc miền giá trị (HTTP 400). */
export class ValidationError extends DomainError {
  public override readonly statusCode = 400;

  /** Khởi tạo lỗi dữ liệu không hợp lệ (HTTP 400). */
  public constructor(message: string) {
    super(message);
  }
}

/** Lỗi chưa xác thực hoặc token không hợp lệ/hết hạn (HTTP 401). */
export class UnauthorizedError extends DomainError {
  public override readonly statusCode = 401;

  /** Khởi tạo lỗi chưa đăng nhập / phiên không hợp lệ (HTTP 401). */
  public constructor(message = 'Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ.') {
    super(message);
  }
}

/** Lỗi không đủ quyền thực hiện thao tác theo vai trò (HTTP 403). */
export class ForbiddenError extends DomainError {
  public override readonly statusCode = 403;

  /** Khởi tạo lỗi từ chối quyền truy cập (HTTP 403). */
  public constructor(message = 'Bạn không có quyền thực hiện thao tác này.') {
    super(message);
  }
}

/** Lỗi không tìm thấy tài nguyên yêu cầu (HTTP 404). */
export class NotFoundError extends DomainError {
  public override readonly statusCode = 404;

  /** Khởi tạo lỗi không tìm thấy bản ghi (HTTP 404). */
  public constructor(message: string) {
    super(message);
  }
}

/** Lỗi xung đột dữ liệu, ví dụ trùng email hoặc trùng lịch sân (HTTP 409). */
export class ConflictError extends DomainError {
  public override readonly statusCode = 409;

  /** Khởi tạo lỗi xung đột trạng thái/dữ liệu (HTTP 409). */
  public constructor(message: string) {
    super(message);
  }
}
