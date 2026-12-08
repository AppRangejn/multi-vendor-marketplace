import type { ConfigService } from '@nestjs/config';
import type { Env } from '#config/env.schema.js';
import { MockPaymentGateway } from './mock-payment.gateway.js';

const gateway = (failureRate: number) =>
  new MockPaymentGateway({
    get: () => failureRate,
  } as unknown as ConfigService<Env, true>);

const charge = (idempotencyKey: string) => ({
  idempotencyKey,
  amount: 1_000,
  currency: 'UAH',
  reference: 'order',
});

describe('MockPaymentGateway', () => {
  it('returns the same result for retries with the same key', async () => {
    const mock = gateway(0.5);
    const first = await mock.charge(charge('payment-1'));
    expect(await mock.charge(charge('payment-1'))).toEqual(first);
  });

  it('always captures at rate 0 and always declines at rate 1', async () => {
    expect((await gateway(0).charge(charge('a'))).status).toBe('captured');
    expect((await gateway(1).charge(charge('a'))).status).toBe('declined');
  });

  it('declines roughly the configured share of charges', async () => {
    const mock = gateway(0.3);
    const results = await Promise.all(
      Array.from({ length: 1_000 }, (_, i) => mock.charge(charge(`k${i}`))),
    );
    const declined = results.filter((r) => r.status === 'declined').length;
    expect(declined).toBeGreaterThan(220);
    expect(declined).toBeLessThan(380);
  });

  it('derives refund references from the refund key', async () => {
    const mock = gateway(0);
    const request = {
      idempotencyKey: 'refund-1',
      providerRef: 'mock_ch_x',
      amount: 10,
      currency: 'UAH',
    };
    expect(await mock.refund(request)).toEqual(await mock.refund(request));
  });
});
