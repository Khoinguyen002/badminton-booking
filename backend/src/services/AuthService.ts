import { PublicUserProfile, User } from '../domain/entities/User.js';
import { UnauthorizedError } from '../domain/errors/DomainError.js';
import { UserRepository } from '../repositories/UserRepository.js';
import { JwtTokenService } from '../utils/JwtTokenService.js';
import { PasswordHasher } from '../utils/PasswordHasher.js';
import { assertSafeString } from '../utils/validation.js';

export interface AuthResult {
  token: string;
  user: PublicUserProfile;
}

export class AuthService {
  private readonly userRepository: UserRepository;
  private readonly passwordHasher: PasswordHasher;
  private readonly jwtTokenService: JwtTokenService;

  public constructor(
    userRepository: UserRepository,
    passwordHasher: PasswordHasher,
    jwtTokenService: JwtTokenService,
  ) {
    this.userRepository = userRepository;
    this.passwordHasher = passwordHasher;
    this.jwtTokenService = jwtTokenService;
  }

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

  public getCurrentProfile(actor: User): { user: PublicUserProfile } {
    return {
      user: actor.toPublicProfile(),
    };
  }
}
