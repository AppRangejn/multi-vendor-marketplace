import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { THROTTLE } from '#common/constants/index.js';
import { CurrentUser } from '#common/decorators/current-user.decorator.js';
import { Public } from '#common/decorators/public.decorator.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import type { AuthUser } from '#common/types/auth-user.interface.js';
import { VerifyEmailDto } from '../dto/verify-email.dto.js';
import { EmailVerificationService } from '../services/email-verification.service.js';

@ApiTags('auth')
@Controller('auth/verify-email')
export class EmailVerificationController {
  constructor(private readonly verification: EmailVerificationService) {}

  @Post()
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Email verified' })
  @ApiUnprocessableEntityResponse({ type: ApiErrorResponseDto })
  verify(@Body() dto: VerifyEmailDto): Promise<void> {
    return this.verification.verify(dto.token);
  }

  @Post('resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: THROTTLE.EMAIL_VERIFICATION_RESEND })
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'A new verification email is queued' })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  resend(@CurrentUser() user: AuthUser): Promise<void> {
    return this.verification.resend(user.id);
  }
}
