import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiExcludeEndpoint,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AUTH, COOKIE, ERROR_CODE, THROTTLE } from '#common/constants/index.js';
import { Public } from '#common/decorators/public.decorator.js';
import { ThrottlePerEmail } from '#common/decorators/throttle-per-email.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import { UnauthorizedException } from '#common/exceptions/app.exception.js';
import type { Env } from '#config/env.schema.js';
import type { User } from '#generated/prisma/client.js';
import { AuthResponseDto } from '../dto/auth-response.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { RegisterDto } from '../dto/register.dto.js';
import { OAuthRedirectFilter } from '../filters/oauth-redirect.filter.js';
import { GoogleOAuthGuard } from '../guards/google-oauth.guard.js';
import { AuthService, type AuthSession } from '../services/auth.service.js';
import { TokenService } from '../services/token.service.js';
import {
  clearRefreshCookie,
  clientMetaOf,
  readRefreshCookie,
  setRefreshCookie,
} from '../utils/refresh-cookie.js';

@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('register')
  @Throttle({ default: THROTTLE.REGISTER })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    return this.respond(res, await this.auth.register(dto, clientMetaOf(req)));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: THROTTLE.LOGIN })
  @ThrottlePerEmail()
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    return this.respond(res, await this.auth.login(dto, clientMetaOf(req)));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: THROTTLE.REFRESH })
  @ApiCookieAuth(COOKIE.REFRESH_TOKEN)
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const token = readRefreshCookie(req);
    if (!token) {
      throw new UnauthorizedException(
        'Refresh token is missing',
        ERROR_CODE.REFRESH_TOKEN_INVALID,
      );
    }
    try {
      return this.respond(
        res,
        await this.auth.refresh(token, clientMetaOf(req)),
      );
    } catch (error) {
      clearRefreshCookie(res, this.secureCookie);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth(COOKIE.REFRESH_TOKEN)
  @ApiNoContentResponse()
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = readRefreshCookie(req);
    if (token) await this.auth.logout(token);
    clearRefreshCookie(res, this.secureCookie);
  }

  @Get('google')
  @UseGuards(GoogleOAuthGuard)
  @UseFilters(OAuthRedirectFilter)
  @ApiFoundResponse({
    description:
      'Redirects to the Google consent screen, or back to the frontend callback with ?error=CODE',
  })
  google(): void {}

  @Get('google/callback')
  @UseGuards(GoogleOAuthGuard)
  @UseFilters(OAuthRedirectFilter)
  @ApiExcludeEndpoint()
  async googleCallback(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const session = await this.auth.startSession(
      req.user as User,
      clientMetaOf(req),
    );
    setRefreshCookie(
      res,
      session.refreshToken,
      this.tokens.refreshTokenTtlMs,
      this.secureCookie,
    );
    res.redirect(
      new URL(
        AUTH.FRONTEND_OAUTH_CALLBACK_PATH,
        this.config.get('FRONTEND_URL', { infer: true }),
      ).toString(),
    );
  }

  private get secureCookie(): boolean {
    return this.config.get('COOKIE_SECURE', { infer: true });
  }

  private respond(res: Response, session: AuthSession): AuthResponseDto {
    setRefreshCookie(
      res,
      session.refreshToken,
      this.tokens.refreshTokenTtlMs,
      this.secureCookie,
    );
    return session.response;
  }
}
