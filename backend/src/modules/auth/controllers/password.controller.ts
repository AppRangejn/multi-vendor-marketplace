import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { THROTTLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import type { Env } from '#config/env.schema.js';
import { AuthResponseDto } from '../dto/auth-response.dto.js';
import { ChangePasswordDto } from '../dto/change-password.dto.js';
import { AuthService } from '../services/auth.service.js';
import { TokenService } from '../services/token.service.js';
import { clientMetaOf, setRefreshCookie } from '../utils/refresh-cookie.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me/password')
export class PasswordController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: THROTTLE.PASSWORD_CHANGE })
  @ApiOkResponse({
    type: AuthResponseDto,
    description: 'Password set; every other session is signed out',
  })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiUnprocessableEntityResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  async change(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const session = await this.auth.changePassword(
      user.id,
      dto,
      clientMetaOf(req),
    );
    setRefreshCookie(
      res,
      session.refreshToken,
      this.tokens.refreshTokenTtlMs,
      this.config.get('COOKIE_SECURE', { infer: true }),
    );
    return session.response;
  }
}
