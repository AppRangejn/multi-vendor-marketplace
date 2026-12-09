import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ClsService } from 'nestjs-cls';
import {
  ERROR_CODE,
  type ErrorCode,
  HEADER,
  METRIC_LABEL,
  RETRY_AFTER_SECONDS,
} from '#common/constants/index.js';
import type { ApiErrorResponseDto } from '#common/dto/api-error-response.dto.js';
import { AppException } from '#common/exceptions/app.exception.js';
import { isDatabaseUnavailable } from '#common/utils/prisma-errors.js';
import { Prisma } from '#generated/prisma/client.js';
import { MetricsService } from '#infrastructure/observability/metrics.service.js';

type MappedError = Pick<
  ApiErrorResponseDto,
  'statusCode' | 'code' | 'message' | 'details'
>;

const STATUS_TO_CODE: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ERROR_CODE.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ERROR_CODE.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ERROR_CODE.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ERROR_CODE.NOT_FOUND,
  [HttpStatus.CONFLICT]: ERROR_CODE.CONFLICT,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ERROR_CODE.VALIDATION_FAILED,
  [HttpStatus.TOO_MANY_REQUESTS]: ERROR_CODE.RATE_LIMITED,
};

const PRISMA_TO_ERROR: Record<string, MappedError> = {
  P2002: {
    statusCode: HttpStatus.CONFLICT,
    code: ERROR_CODE.CONFLICT,
    message: 'Resource already exists',
  },
  P2003: {
    statusCode: HttpStatus.BAD_REQUEST,
    code: ERROR_CODE.BAD_REQUEST,
    message: 'Referenced resource does not exist',
  },
  P2025: {
    statusCode: HttpStatus.NOT_FOUND,
    code: ERROR_CODE.NOT_FOUND,
    message: 'Resource not found',
  },
  P2034: {
    statusCode: HttpStatus.CONFLICT,
    code: ERROR_CODE.CONFLICT,
    message: 'Concurrent update, please retry',
  },
};

const DATABASE_UNAVAILABLE: MappedError = {
  statusCode: HttpStatus.SERVICE_UNAVAILABLE,
  code: ERROR_CODE.SERVICE_UNAVAILABLE,
  message: 'The service is temporarily busy, please retry shortly',
};

const INTERNAL: MappedError = {
  statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
  code: ERROR_CODE.INTERNAL,
  message: 'Internal server error',
};

@Catch()
@Injectable()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    private readonly cls: ClsService,
    private readonly metrics: MetricsService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception;

    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();
    const error = this.map(exception);

    if (error === DATABASE_UNAVAILABLE) {
      this.logger.warn(
        { err: exception, path: request.url, method: request.method },
        'Database is busy or unreachable, asked the client to retry',
      );
    } else if (
      error.statusCode >= 500 &&
      !(exception instanceof AppException)
    ) {
      this.logger.error(
        { err: exception, path: request.url, method: request.method },
        'Unhandled exception',
      );
    }
    this.metrics.httpErrors.inc({
      [METRIC_LABEL.STATUS]: error.statusCode,
      [METRIC_LABEL.CODE]: error.code,
    });

    const body: ApiErrorResponseDto = {
      ...error,
      correlationId: this.cls.isActive() ? (this.cls.getId() ?? null) : null,
      path: request.originalUrl ?? request.url,
      timestamp: new Date().toISOString(),
    };
    if (response.headersSent) return;
    if (error.statusCode === HttpStatus.SERVICE_UNAVAILABLE) {
      response.setHeader(HEADER.RETRY_AFTER, String(RETRY_AFTER_SECONDS));
    }
    response.status(error.statusCode).json(body);
  }

  map(exception: unknown): MappedError {
    if (exception instanceof AppException) {
      return {
        statusCode: exception.status,
        code: exception.code,
        message: exception.message,
        details: exception.details,
      };
    }
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      return {
        statusCode,
        code:
          STATUS_TO_CODE[statusCode] ??
          (statusCode >= 500 ? ERROR_CODE.INTERNAL : ERROR_CODE.BAD_REQUEST),
        message:
          statusCode >= 500 ? INTERNAL.message : this.httpMessage(exception),
      };
    }
    if (isDatabaseUnavailable(exception)) return DATABASE_UNAVAILABLE;
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return PRISMA_TO_ERROR[exception.code] ?? INTERNAL;
    }
    return INTERNAL;
  }

  private httpMessage(exception: HttpException): string {
    const response = exception.getResponse();
    if (typeof response === 'string') return response;
    const message = (response as { message?: unknown }).message;
    if (Array.isArray(message)) return message.join('; ');
    return typeof message === 'string' ? message : exception.message;
  }
}
