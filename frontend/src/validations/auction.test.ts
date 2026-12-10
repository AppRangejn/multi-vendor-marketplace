import { describe, expect, it } from 'vitest';
import { VALIDATION_MESSAGES } from '@/constants/messages';
import { bidSchema } from './auction';

const errorsOf = (amount: string) =>
  bidSchema(125000)
    .validate({ amount })
    .then(() => [])
    .catch((error: { errors: string[] }) => error.errors);

describe('bidSchema', () => {
  it('accepts the minimum and amounts with kopiykas', async () => {
    expect(await errorsOf('1250')).toEqual([]);
    expect(await errorsOf('1300.55')).toEqual([]);
  });

  it('accepts a comma as the decimal separator', async () => {
    expect(await errorsOf('1300,55')).toEqual([]);
    expect(bidSchema(125000).cast({ amount: '1300,55' }).amount).toBe(1300.55);
  });

  it('rejects low, empty and fractional-kopiyka bids', async () => {
    expect((await errorsOf('1249.99'))[0]).toMatch(/^Мінімум/);
    expect(await errorsOf('')).toEqual([VALIDATION_MESSAGES.REQUIRED]);
    expect(await errorsOf('1300.555')).toEqual([VALIDATION_MESSAGES.KOPIYKAS]);
  });
});
