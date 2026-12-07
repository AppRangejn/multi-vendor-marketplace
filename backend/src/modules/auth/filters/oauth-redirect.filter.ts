import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { AUTH, ERROR_CODE } from '#common/constants/index.js';
import { AppException } from '#common/exceptions/app.exception.js';
import type { Env } from '#config/env.schema.js';

@Catch()
@Injectable()
export class OAuthRedirectFilter implements ExceptionFilter {
  constructor(private readonly config: ConfigService<Env, true>) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const code =
      exception instanceof AppException
        ? exception.code
        : ERROR_CODE.OAUTH_FAILED;
    const target = new URL(
      AUTH.FRONTEND_OAUTH_CALLBACK_PATH,
      this.config.get('FRONTEND_URL', { infer: true }),
    );
    target.searchParams.set('error', code);
    response.redirect(target.toString());
  }
}
