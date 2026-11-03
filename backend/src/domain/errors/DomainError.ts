export abstract class DomainError extends Error {
  public abstract readonly statusCode: number;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  public override readonly statusCode = 400;

  public constructor(message: string) {
    super(message);
  }
}

export class UnauthorizedError extends DomainError {
  public override readonly statusCode = 401;

  public constructor(message = 'Chưa đăng nhập hoặc phiên đăng nhập không hợp lệ.') {
    super(message);
  }
}

export class ForbiddenError extends DomainError {
  public override readonly statusCode = 403;

  public constructor(message = 'Bạn không có quyền thực hiện thao tác này.') {
    super(message);
  }
}

export class NotFoundError extends DomainError {
  public override readonly statusCode = 404;

  public constructor(message: string) {
    super(message);
  }
}

export class ConflictError extends DomainError {
  public override readonly statusCode = 409;

  public constructor(message: string) {
    super(message);
  }
}
