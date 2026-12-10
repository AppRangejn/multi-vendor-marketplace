import { describe, expect, it } from 'vitest';
import { VALIDATION_MESSAGES } from '@/constants/messages';
import { priceRangeSchema } from './catalog';

const errorsOf = (value: object) =>
  priceRangeSchema
    .validate(value, { abortEarly: false })
    .then(() => [])
    .catch((error: { errors: string[] }) => error.errors);

describe('priceRangeSchema', () => {
  it('accepts empty and ordered ranges', async () => {
    expect(await errorsOf({ min: '', max: '' })).toEqual([]);
    expect(await errorsOf({ min: '10', max: '20.5' })).toEqual([]);
    expect(await errorsOf({ min: '10,25', max: '20,5' })).toEqual([]);
    expect(priceRangeSchema.cast({ min: '10,25', max: '' }).min).toBe(10.25);
  });

  it('rejects negative, non-numeric and inverted ranges', async () => {
    expect(await errorsOf({ min: '-1', max: '' })).toEqual([
      VALIDATION_MESSAGES.NOT_NEGATIVE,
    ]);
    expect(await errorsOf({ min: 'abc', max: '' })).toEqual([
      VALIDATION_MESSAGES.NUMBER,
    ]);
    expect(await errorsOf({ min: '30', max: '20' })).toEqual([
      VALIDATION_MESSAGES.PRICE_RANGE,
    ]);
  });
});
