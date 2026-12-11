import { PublicUserProfile, User } from '../domain/entities/User.js';
import { UnauthorizedError } from '../domain/errors/DomainError.js';
import { UserRepository } from '../repositories/UserRepository.js';
import { JwtTokenService } from '../utils/JwtTokenService.js';
import { PasswordHasher } from '../utils/PasswordHasher.js';
import { assertSafeString } from '../utils/validation.js';

/** Kết quả trả về sau khi đăng nhập hoặc đăng ký thành công. */
export interface AuthResult {
  token: string;
  user: PublicUserProfile;
}

/**
 * Service điều phối nghiệp vụ xác thực tài khoản (đăng ký khách hàng, đăng nhập, lấy hồ sơ hiện tại).
 */
export class AuthService {
  private readonly userRepository: UserRepository;
  private readonly passwordHasher: PasswordHasher;
  private readonly jwtTokenService: JwtTokenService;

  /**
   * Khởi tạo AuthService với UserRepository, PasswordHasher và JwtTokenService.
   */
  public constructor(
    userRepository: UserRepository,
    passwordHasher: PasswordHasher,
    jwtTokenService: JwtTokenService,
  ) {
    this.userRepository = userRepository;
    this.passwordHasher = passwordHasher;
    this.jwtTokenService = jwtTokenService;
  }

  /**
   * Đăng ký tài khoản Khách hàng mới (`CUSTOMER`), băm mật khẩu an toàn và cấp phát JWT.
   */
  public async registerCustomer(input: {
    fullName: unknown;
    email: unknown;
    password: unknown;
  }): Promise<AuthResult> {
    const fullName = assertSafeString(input.fullName, 'Họ và tên');
    const email = assertSafeString(input.email, 'Email');
    const passwordHash = await this.passwordHasher.hash(input.password);

    const user = await this.userRepository.create({
      fullName,
      email,
      passwordHash,
      role: 'CUSTOMER',
    });

    const token = await this.jwtTokenService.signToken({
      userId: user.id,
      role: user.role,
    });

    return {
      token,
      user: user.toPublicProfile(),
    };
  }

  /**
   * Xác thực thông tin đăng nhập bằng email & mật khẩu; ném `UnauthorizedError` nếu sai thông tin.
   */
  public async login(input: {
    email: unknown;
    password: unknown;
  }): Promise<AuthResult> {
    const email = assertSafeString(input.email, 'Email').trim().toLowerCase();
    if (!email) {
      throw new UnauthorizedError('Email hoặc mật khẩu không chính xác.');
    }

    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Email hoặc mật khẩu không chính xác.');
    }

    const isPasswordValid = await user.verifyPassword(
      input.password,
      this.passwordHasher,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedError('Email hoặc mật khẩu không chính xác.');
    }

    const token = await this.jwtTokenService.signToken({
      userId: user.id,
      role: user.role,
    });

    return {
      token,
      user: user.toPublicProfile(),
    };
  }

  /**
   * Trả về thông tin hồ sơ công khai của người dùng đang đăng nhập.
   */
  public getCurrentProfile(actor: User): { user: PublicUserProfile } {
    return {
      user: actor.toPublicProfile(),
    };
  }
}
