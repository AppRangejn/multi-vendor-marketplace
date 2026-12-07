import { Injectable } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { AUTH, ERROR_CODE } from '#common/constants/index.js';
import {
  ConflictStateException,
  UnauthorizedException,
} from '#common/exceptions/app.exception.js';
import type { ClientMeta } from '#common/types/auth-user.interface.js';
import { Prisma, type User } from '#generated/prisma/client.js';
import { UserResponseDto } from '#modules/users/dto/user-response.dto.js';
import { UsersRepository } from '#modules/users/repositories/users.repository.js';
import { UsersService } from '#modules/users/services/users.service.js';
import type { AuthResponseDto } from '../dto/auth-response.dto.js';
import type { LoginDto } from '../dto/login.dto.js';
import type { RegisterDto } from '../dto/register.dto.js';
import { TokenService } from './token.service.js';

export interface AuthSession {
  response: AuthResponseDto;
  refreshToken: string;
}

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UsersRepository,
    private readonly usersService: UsersService,
    private readonly tokens: TokenService,
  ) {}

  async register(dto: RegisterDto, meta: ClientMeta): Promise<AuthSession> {
    const passwordHash = await hash(dto.password);
    const user = await this.users
      .create({
        email: dto.email,
        name: dto.name,
        passwordHash,
        emailVerified: false,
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
