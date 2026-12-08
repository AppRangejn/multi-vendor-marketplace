import type { ConfigService } from '@nestjs/config';
import type { Env } from '#config/env.schema.js';
import {
  calculateCommission,
  CommissionService,
} from './commission.service.js';

describe('calculateCommission', () => {
  it.each([
    [10_000, 1_000, 1_000],
    [12_345, 1_000, 1_235],
    [12_344, 1_000, 1_234],
    [5, 1_000, 1],
    [4, 1_000, 0],
    [99_999, 250, 2_500],
    [100_000, 0, 0],
    [100_000, 10_000, 100_000],
  ])('%i at %i bps = %i', (amount, bps, expected) => {
    expect(calculateCommission(amount, bps)).toBe(expected);
  });

  it('uses the configured platform rate by default', () => {
    const config = { get: vi.fn().mockReturnValue(1_500) };
    const service = new CommissionService(
      config as unknown as ConfigService<Env, true>,
    );
    expect(service.rateBps).toBe(1_500);
    expect(service.calculate(10_000)).toBe(1_500);
    expect(service.calculate(10_000, 500)).toBe(500);
  });
});
