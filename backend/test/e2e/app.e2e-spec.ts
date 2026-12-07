import { Controller, Get, type INestApplication, Query } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ERROR_CODE, HEADER } from '../../src/common/constants/index.js';
import { Public } from '../../src/common/decorators/public.decorator.js';
import { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { createTestApp } from '../utils/create-test-app.js';

@Public()
@Controller('probe')
class ProbeController {
  @Get()
  list(@Query() query: PaginationQueryDto) {
    return query;
  }

  @Get('boom')
  boom() {
    throw new Error('secret internals');
  }
}

describe('App foundation (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp([ProbeController]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health reports the database and redis as up', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' }, redis: { status: 'up' } },
    });
  });

  it('GET /metrics exposes Prometheus metrics', async () => {
    const res = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(res.text).toContain('http_request_duration_seconds');
  });

  it('serves routes under /api/v1 and transforms validated query params', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe?limit=5')
      .expect(200);
    expect(res.body).toEqual({ limit: 5, offset: 0 });
  });

  it('returns the standard error body for validation errors', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe?limit=1000&extra=1')
      .expect(400);

    expect(res.body).toMatchObject({
      statusCode: 400,
      code: ERROR_CODE.VALIDATION_FAILED,
      path: '/api/v1/probe?limit=1000&extra=1',
    });
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'limit' }),
        expect.objectContaining({ field: 'extra' }),
      ]),
    );
  });

  it('returns 404 in the standard format and echoes the correlation id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .set(HEADER.CORRELATION_ID, 'e2e-corr-1')
      .expect(404);

    expect(res.headers[HEADER.CORRELATION_ID]).toBe('e2e-corr-1');
    expect(res.body).toMatchObject({
      code: ERROR_CODE.NOT_FOUND,
      correlationId: 'e2e-corr-1',
    });
  });

  it('generates a correlation id when none is sent', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .expect(404);
    expect(res.headers[HEADER.CORRELATION_ID]).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.correlationId).toBe(res.headers[HEADER.CORRELATION_ID]);
  });

  it('does not leak internals of unexpected errors', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe/boom')
      .expect(500);
    expect(res.body).toMatchObject({
      code: ERROR_CODE.INTERNAL,
      message: 'Internal server error',
    });
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});
