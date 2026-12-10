import { Injectable } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { AUTH, ERROR_CODE } from '#common/constants/index.js';
import {
  BusinessRuleException,
  ConflictStateException,
  UnauthorizedException,
} from '#common/exceptions/app.exception.js';
import type { ClientMeta } from '#common/types/auth-user.interface.js';
import type { User } from '#generated/prisma/client.js';
import { PrismaService } from '#infrastructure/database/prisma.service.js';
import { UserResponseDto } from '#modules/users/dto/user-response.dto.js';
import { UsersRepository } from '#modules/users/repositories/users.repository.js';
import { UsersService } from '#modules/users/services/users.service.js';
import type { AuthResponseDto } from '../dto/auth-response.dto.js';
import type { ChangePasswordDto } from '../dto/change-password.dto.js';
import type { LoginDto } from '../dto/login.dto.js';
import type { RegisterDto } from '../dto/register.dto.js';
import { EmailVerificationService } from './email-verification.service.js';
import { TokenService } from './token.service.js';
import { isUniqueViolation } from '#common/utils/prisma-errors.js';

export interface AuthSession {
  response: AuthResponseDto;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UsersRepository,
    private readonly usersService: UsersService,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
    private readonly verification: EmailVerificationService,
  ) {}

  async register(dto: RegisterDto, meta: ClientMeta): Promise<AuthSession> {
    const passwordHash = await hash(dto.password);
    const user = await this.prisma
      .$transaction(async (tx) => {
        const created = await this.users.create(
          {
            email: dto.email,
            name: dto.name,
            passwordHash,
            emailVerified: false,
          },
          tx,
        );
        await this.verification.request(tx, created);
        return created;
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw new ConflictStateException(
            ERROR_CODE.EMAIL_TAKEN,
            'Email is already registered',
          );
        }
        throw error;
      });
    return this.startSession(user, meta);
  }

  async login(dto: LoginDto, meta: ClientMeta): Promise<AuthSession> {
    const user = await this.users.findByEmail(dto.email);
    const passwordMatches = user?.passwordHash
      ? await verify(user.passwordHash, dto.password)
      : await this.verifyAgainstDummy(dto.password);

    if (!user || !passwordMatches) {
      throw new UnauthorizedException(
        'Invalid email or password',
        ERROR_CODE.INVALID_CREDENTIALS,
      );
    }
    return this.startSession(user, meta);
  }

  async refresh(refreshToken: string, meta: ClientMeta): Promise<AuthSession> {
    const rotated = await this.tokens.rotateRefreshToken(refreshToken, meta);
    const user = await this.usersService.getById(rotated.userId);
    return {
      response: await this.buildResponse(user),
      refreshToken: rotated.refreshToken,
    };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: ClientMeta,
  ): Promise<AuthSession> {
    const user = await this.usersService.getById(userId);
    if (user.passwordHash) {
      const matches =
        dto.currentPassword !== undefined &&
        (await verify(user.passwordHash, dto.currentPassword));
      if (!matches) {
        throw new BusinessRuleException(
          ERROR_CODE.CURRENT_PASSWORD_INVALID,
          'Current password is missing or incorrect',
        );
      }
    }
    const passwordHash = await hash(dto.newPassword);
    const refreshToken = await this.prisma.$transaction(async (tx) => {
      const replaced = await this.users.replacePasswordHash(
        user.id,
        user.passwordHash,
        passwordHash,
        tx,
      );
      if (!replaced) {
        throw new ConflictStateException(
          ERROR_CODE.CONFLICT,
          'Password was changed concurrently',
        );
      }
      return this.tokens.replaceAllRefreshTokens(user.id, meta, tx);
    });
    await this.tokens.revokeAccessTokens(user.id, new Date());
    return {
      response: await this.buildResponse({ ...user, passwordHash }),
      refreshToken,
    };
  }

  logout(refreshToken: string): Promise<void> {
    return this.tokens.revokeRefreshToken(refreshToken);
  }

  async startSession(user: User, meta: ClientMeta): Promise<AuthSession> {
    return {
      response: await this.buildResponse(user),
      refreshToken: await this.tokens.issueRefreshToken(user.id, meta),
    };
  }

  private async buildResponse(user: User): Promise<AuthResponseDto> {
    const { accessToken, expiresIn } = await this.tokens.signAccessToken({
      id: user.id,
      email: user.email,
      roles: user.roles,
    });
    return {
      accessToken,
      tokenType: AUTH.TOKEN_TYPE,
      expiresIn,
      user: UserResponseDto.from(user),
    };
  }

  private async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= hash(AUTH.DUMMY_PASSWORD);
    await verify(await this.dummyHash, password);
    return false;
  }
}
