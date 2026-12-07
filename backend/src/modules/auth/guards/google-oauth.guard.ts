import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { AUTH, ERROR_CODE } from '#common/constants/index.js';
import {
  AppException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '#common/exceptions/app.exception.js';
import type { Env } from '#config/env.schema.js';
import { isGoogleConfigured } from '../strategies/google.strategy.js';

@Injectable()
export class GoogleOAuthGuard extends AuthGuard(AUTH.GOOGLE_STRATEGY) {
  constructor(private readonly config: ConfigService<Env, true>) {
    super({ session: false });
  }

  override canActivate(context: ExecutionContext) {
    if (!isGoogleConfigured(this.config)) {
      throw new ServiceUnavailableException(
        'Google sign-in is not configured',
        ERROR_CODE.OAUTH_PROVIDER_DISABLED,
      );
    }
    return super.canActivate(context);
  }

  override handleRequest<TUser>(error: unknown, user: TUser | false): TUser {
    if (error instanceof AppException) throw error;
    if (error || !user) {
      throw new UnauthorizedException(
        'Google sign-in failed',
        ERROR_CODE.OAUTH_FAILED,
      );
    }
    return user;
  }
}
