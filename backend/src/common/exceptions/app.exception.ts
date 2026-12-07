import { HttpStatus } from '@nestjs/common';
import { ERROR_CODE, type ErrorCode } from '#common/constants/index.js';

export class AppException extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: HttpStatus,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class EntityNotFoundException extends AppException {
  constructor(entity: string, details?: unknown) {
    super(
      ERROR_CODE.NOT_FOUND,
      `${entity} not found`,
      HttpStatus.NOT_FOUND,
      details,
    );
  }
}

export class ConflictStateException extends AppException {
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(code, message, HttpStatus.CONFLICT, details);
  }
}

export class BusinessRuleException extends AppException {
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(code, message, HttpStatus.UNPROCESSABLE_ENTITY, details);
  }
}

export class ForbiddenActionException extends AppException {
  constructor(message = 'Forbidden', code: ErrorCode = ERROR_CODE.FORBIDDEN) {
    super(code, message, HttpStatus.FORBIDDEN);
  }
}

export class UnauthorizedException extends AppException {
  constructor(
    message = 'Unauthorized',
    code: ErrorCode = ERROR_CODE.UNAUTHORIZED,
  ) {
    super(code, message, HttpStatus.UNAUTHORIZED);
  }
}

export interface FieldValidationError {
  field: string;
  errors: string[];
}

export class RequestValidationException extends AppException {
  constructor(details: FieldValidationError[]) {
    super(
      ERROR_CODE.VALIDATION_FAILED,
      'Validation failed',
      HttpStatus.BAD_REQUEST,
      details,
    );
  }
}

export class ServiceUnavailableException extends AppException {
  constructor(
    message = 'Service unavailable',
    code: ErrorCode = ERROR_CODE.SERVICE_UNAVAILABLE,
  ) {
    super(code, message, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
