import {
  type ArgumentsHost,
  BadRequestException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ClsService } from 'nestjs-cls';
import { ERROR_CODE } from '#common/constants/index.js';
import {
  BusinessRuleException,
  EntityNotFoundException,
  ServiceUnavailableException,
} from '#common/exceptions/app.exception.js';
import { Prisma } from '#generated/prisma/client.js';
import type { MetricsService } from '#infrastructure/observability/metrics.service.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function setup() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const inc = vi.fn();
  const response = { status, headersSent: false };
  const request = { url: '/api/v1/x', originalUrl: '/api/v1/x', method: 'GET' };
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  const cls = {
    isActive: () => true,
    getId: () => 'corr-1',
  } as unknown as ClsService;
  const metrics = { httpErrors: { inc } } as unknown as MetricsService;
  return {
    filter: new AllExceptionsFilter(cls, metrics),
    host,
    status,
    json,
    inc,
  };
}

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('db error', {
    code,
    clientVersion: 'test',
  });

describe('AllExceptionsFilter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('renders an AppException with its own code, status and details', () => {
    const { filter, host, status, json, inc } = setup();

    filter.catch(
      new BusinessRuleException(ERROR_CODE.BID_TOO_LOW, 'Bid too low', {
        min: 500,
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 422,
        code: ERROR_CODE.BID_TOO_LOW,
        message: 'Bid too low',
        details: { min: 500 },
        correlationId: 'corr-1',
        path: '/api/v1/x',
      }),
    );
    expect(inc).toHaveBeenCalledWith({
      status: 422,
      code: ERROR_CODE.BID_TOO_LOW,
    });
  });

  it.each([
    [
      new EntityNotFoundException('Product'),
      404,
      ERROR_CODE.NOT_FOUND,
      'Product not found',
    ],
    [new NotFoundException(), 404, ERROR_CODE.NOT_FOUND, 'Not Found'],
    [
      new BadRequestException(['a is bad', 'b is bad']),
      400,
      ERROR_CODE.BAD_REQUEST,
      'a is bad; b is bad',
    ],
    [prismaError('P2002'), 409, ERROR_CODE.CONFLICT, 'Resource already exists'],
    [prismaError('P2025'), 404, ERROR_CODE.NOT_FOUND, 'Resource not found'],
    [
      prismaError('P2034'),
      409,
      ERROR_CODE.CONFLICT,
      'Concurrent update, please retry',
    ],
  ])('maps %o', (exception, statusCode, code, message) => {
    const { filter } = setup();
    expect(filter.map(exception)).toMatchObject({ statusCode, code, message });
  });

  it('hides internals of unknown errors behind a generic 500', () => {
    const { filter, host, json } = setup();

    filter.catch(new Error('connection string postgres://secret leaked'), host);

    const body = json.mock.calls[0][0] as {
      statusCode: number;
      code: string;
      message: string;
    };
    expect(body.statusCode).toBe(500);
    expect(body.code).toBe(ERROR_CODE.INTERNAL);
    expect(body.message).toBe('Internal server error');
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('treats unmapped Prisma errors as internal', () => {
    const { filter } = setup();
    expect(filter.map(prismaError('P1001'))).toMatchObject({
      statusCode: 500,
      code: ERROR_CODE.INTERNAL,
    });
  });

  it('logs unexpected errors but not deliberate 5xx AppExceptions', () => {
    const { filter, host } = setup();
    const logError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    logError.mockClear();

    filter.catch(new ServiceUnavailableException('Provider disabled'), host);
    expect(logError).not.toHaveBeenCalled();

    filter.catch(new Error('boom'), host);
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
