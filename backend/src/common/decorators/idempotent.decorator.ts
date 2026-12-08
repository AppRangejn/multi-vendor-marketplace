import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  HttpStatus,
} from '@nestjs/common';
import { ApiHeader, ApiUnprocessableEntityResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { ERROR_CODE, HEADER, IDEMPOTENCY } from '#common/constants/index.js';
import { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import {
  AppException,
  RequestValidationException,
} from '#common/exceptions/app.exception.js';

export const idempotencyKeyFactory = (
  _data: unknown,
  context: ExecutionContext,
): string => {
  const value = context.switchToHttp().getRequest<Request>().headers[
    HEADER.IDEMPOTENCY_KEY
  ];
  if (typeof value !== 'string' || value.length === 0) {
    throw new AppException(
      ERROR_CODE.IDEMPOTENCY_KEY_REQUIRED,
      `The ${HEADER.IDEMPOTENCY_KEY} header is required`,
      HttpStatus.BAD_REQUEST,
    );
  }
  if (
    value.length < IDEMPOTENCY.KEY_MIN_LENGTH ||
    value.length > IDEMPOTENCY.KEY_MAX_LENGTH ||
    !IDEMPOTENCY.KEY_PATTERN.test(value)
  ) {
    throw new RequestValidationException([
      {
        field: HEADER.IDEMPOTENCY_KEY,
        errors: [
          `must be ${IDEMPOTENCY.KEY_MIN_LENGTH}-${IDEMPOTENCY.KEY_MAX_LENGTH} printable ASCII characters`,
        ],
      },
    ]);
  }
  return value;
};

export const IdempotencyKey = createParamDecorator(idempotencyKeyFactory);

export const Idempotent = () =>
  applyDecorators(
    ApiHeader({
      name: HEADER.IDEMPOTENCY_KEY,
      required: true,
      description:
        'Unique key per logical operation; retries with the same key replay the first result',
    }),
    ApiUnprocessableEntityResponse({ type: ApiErrorResponseDto }),
  );
