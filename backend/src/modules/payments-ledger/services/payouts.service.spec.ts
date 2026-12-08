import type { PrismaService } from '#infrastructure/database/prisma.service.js';
import type { LedgerRepository } from '../repositories/ledger.repository.js';
import type { PayoutsRepository } from '../repositories/payouts.repository.js';
import type { LedgerService } from './ledger.service.js';
import { PayoutsService } from './payouts.service.js';

function setup(entries: Record<string, number[]>) {
  const prisma = {
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) => fn({})),
  };
  const ledgerEntries = {
    sellersWithEligible: vi.fn().mockResolvedValue(Object.keys(entries)),
    findEligible: vi.fn((sellerId: string) =>
      Promise.resolve(
        entries[sellerId].map((amount, i) => ({
          id: `${sellerId}-${i}`,
          amount,
        })),
      ),
    ),
    attachToPayout: vi.fn(),
  };
  const payouts = {
    lockSeller: vi.fn(),
    create: vi.fn((data: { sellerId: string }) =>
      Promise.resolve({ id: `payout-${data.sellerId}`, ...data }),
    ),
  };
  const ledger = { recordPayout: vi.fn() };
  const service = new PayoutsService(
    prisma as unknown as PrismaService,
    ledgerEntries as unknown as LedgerRepository,
    payouts as unknown as PayoutsRepository,
    ledger as unknown as LedgerService,
  );
  return { service, ledgerEntries, payouts, ledger };
}

describe('PayoutsService.settle', () => {
  it('pays out the eligible net per seller and links the entries', async () => {
    const { service, ledgerEntries, payouts, ledger } = setup({
      s1: [10_000, -1_000],
      s2: [500, -2_000],
    });
    const now = new Date('2026-02-01T00:00:00Z');

    expect(await service.settle(now)).toBe(1);
    expect(ledgerEntries.sellersWithEligible).toHaveBeenCalledWith(
      new Date('2026-01-18T00:00:00Z'),
    );
    expect(payouts.lockSeller).toHaveBeenCalledTimes(2);
    expect(payouts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sellerId: 's1',
        amount: 9_000,
        status: 'PAID',
      }),
      {},
    );
    expect(ledgerEntries.attachToPayout).toHaveBeenCalledWith(
      ['s1-0', 's1-1'],
      'payout-s1',
      {},
    );
    expect(ledger.recordPayout).toHaveBeenCalledWith(
      {},
      's1',
      'payout-s1',
      9_000,
    );
  });
});
