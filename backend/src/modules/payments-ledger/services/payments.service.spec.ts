import type { Payment } from '#generated/prisma/client.js';
import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { OutboxWriter } from '#infrastructure/outbox/outbox.writer.js';
import type { PaymentGateway } from '#infrastructure/payment-gateway/payment-gateway.port.js';
import type { PaymentsRepository } from '../repositories/payments.repository.js';
import { CHARGE_OUTCOME, PaymentsService } from './payments.service.js';

const payment = (overrides: Partial<Payment> = {}) =>
  ({
    id: 'pay-1',
    orderId: 'order-1',
    status: 'PENDING',
    amount: 5_000,
    currency: 'UAH',
    providerRef: null,
    createdAt: new Date(0),
    ...overrides,
  }) as Payment;

function setup(current: Payment | null = payment()) {
  const tx = {};
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  };
  const repo = {
    findByOrder: vi.fn().mockResolvedValue(current),
    settleIfPending: vi.fn().mockResolvedValue(true),
    findStalePending: vi.fn().mockResolvedValue([]),
    recordLateCapture: vi.fn(),
    create: vi.fn(),
  };
  const outbox = { append: vi.fn() };
  const gateway = {
    charge: vi
      .fn()
      .mockResolvedValue({ status: 'captured', providerRef: 'ch_1' }),
    refund: vi.fn().mockResolvedValue({ providerRef: 're_1' }),
  };
  const service = new PaymentsService(
    prisma as unknown as PrismaService,
    repo as unknown as PaymentsRepository,
    outbox as unknown as OutboxWriter,
    gateway as unknown as PaymentGateway,
  );
  return { service, repo, outbox, gateway };
}

const appended = (outbox: { append: ReturnType<typeof vi.fn> }) =>
  outbox.append.mock.calls.map(([, event]) => (event as { type: string }).type);

describe('PaymentsService.charge', () => {
  it('charges with the payment id as idempotency key and emits payment.captured', async () => {
    const { service, repo, gateway, outbox } = setup();

    expect(await service.charge('order-1')).toBe(CHARGE_OUTCOME.CAPTURED);
    expect(gateway.charge).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: 'pay-1', amount: 5_000 }),
    );
    expect(repo.settleIfPending).toHaveBeenCalledWith(
      'pay-1',
      { status: 'CAPTURED', providerRef: 'ch_1' },
      expect.anything(),
    );
    expect(appended(outbox)).toEqual(['payment.captured']);
  });

  it('marks declined charges as failed', async () => {
    const { service, gateway, outbox, repo } = setup();
    gateway.charge.mockResolvedValue({ status: 'declined', reason: 'nsf' });

    expect(await service.charge('order-1')).toBe(CHARGE_OUTCOME.DECLINED);
    expect(repo.settleIfPending.mock.calls[0][1]).toEqual({
      status: 'FAILED',
      failureReason: 'declined: nsf',
    });
    expect(appended(outbox)).toEqual(['payment.failed']);
  });

  it('skips payments that are no longer pending', async () => {
    const { service, gateway } = setup(payment({ status: 'CAPTURED' }));
    expect(await service.charge('order-1')).toBe(CHARGE_OUTCOME.SKIPPED);
    expect(gateway.charge).not.toHaveBeenCalled();
  });

  it('voids a capture that lost the race against the timeout sweep', async () => {
    const { service, repo, gateway, outbox } = setup();
    repo.settleIfPending.mockResolvedValue(false);

    expect(await service.charge('order-1')).toBe(CHARGE_OUTCOME.VOIDED);
    expect(repo.recordLateCapture).toHaveBeenCalledWith('pay-1', 'ch_1');
    expect(gateway.refund).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'void:pay-1',
        providerRef: 'ch_1',
        amount: 5_000,
      }),
    );
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('keeps the late capture recorded when the void fails so a retry voids it', async () => {
    const { service, repo, gateway } = setup();
    repo.settleIfPending.mockResolvedValue(false);
    gateway.refund.mockRejectedValue(new Error('gateway down'));

    await expect(service.charge('order-1')).rejects.toThrow('gateway down');
    expect(repo.recordLateCapture).toHaveBeenCalledWith('pay-1', 'ch_1');
  });

  it('retries the void for a failed payment with a recorded capture', async () => {
    const { service, gateway, repo } = setup(
      payment({ status: 'FAILED', providerRef: 'ch_1' }),
    );

    expect(await service.charge('order-1')).toBe(CHARGE_OUTCOME.VOIDED);
    expect(gateway.charge).not.toHaveBeenCalled();
    expect(repo.settleIfPending).not.toHaveBeenCalled();
    expect(gateway.refund).toHaveBeenCalledWith({
      idempotencyKey: 'void:pay-1',
      providerRef: 'ch_1',
      amount: 5_000,
      currency: 'UAH',
    });
  });

  it('skips failed payments without a capture', async () => {
    const { service, gateway } = setup(payment({ status: 'FAILED' }));
    expect(await service.charge('order-1')).toBe(CHARGE_OUTCOME.SKIPPED);
    expect(gateway.charge).not.toHaveBeenCalled();
    expect(gateway.refund).not.toHaveBeenCalled();
  });

  it('lets gateway errors propagate so the job is retried', async () => {
    const { service, gateway, repo } = setup();
    gateway.charge.mockRejectedValue(new Error('gateway down'));
    await expect(service.charge('order-1')).rejects.toThrow('gateway down');
    expect(repo.settleIfPending).not.toHaveBeenCalled();
  });
});

describe('PaymentsService.expireStale', () => {
  it('fails payments pending past the timeout', async () => {
    const { service, repo, outbox } = setup();
    repo.findStalePending.mockResolvedValue([
      payment(),
      payment({ id: 'pay-2' }),
    ]);
    repo.settleIfPending
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const now = new Date('2026-01-01T00:20:00Z');

    expect(await service.expireStale(now)).toBe(1);
    expect(repo.findStalePending.mock.calls[0][0]).toEqual(
      new Date('2026-01-01T00:05:00Z'),
    );
    expect(appended(outbox)).toEqual(['payment.failed']);
  });
});

describe('PaymentsService.refund', () => {
  it('refunds through the gateway keyed by the refund event', async () => {
    const { service, gateway } = setup(
      payment({ status: 'CAPTURED', providerRef: 'ch_1' }),
    );
    await service.refund({
      refundId: 'evt-1',
      orderId: 'order-1',
      amount: 700,
    });
    expect(gateway.refund).toHaveBeenCalledWith({
      idempotencyKey: 'evt-1',
      providerRef: 'ch_1',
      amount: 700,
      currency: 'UAH',
    });
  });

  it('does nothing without a captured payment', async () => {
    const { service, gateway } = setup(payment());
    await service.refund({
      refundId: 'evt-1',
      orderId: 'order-1',
      amount: 700,
    });
    expect(gateway.refund).not.toHaveBeenCalled();
  });
});
