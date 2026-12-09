import { describe, expect, it } from 'vitest';
import { VALIDATION_MESSAGES } from '@/constants/messages';
import { disputeSchema, profileSchema, reviewSchema } from './account';

const errorsOf = (
  schema: { validate: (v: object, o: object) => Promise<unknown> },
  value: object,
) =>
  schema
    .validate(value, { abortEarly: false })
    .then(() => [])
    .catch((error: { errors: string[] }) => error.errors);

describe('account validation', () => {
  it('requires a star rating for reviews', async () => {
    expect(await errorsOf(reviewSchema, { rating: 0, text: '' })).toEqual([
      'Оберіть оцінку',
    ]);
    expect(await errorsOf(reviewSchema, { rating: 5, text: '' })).toEqual([]);
    expect(
      await errorsOf(reviewSchema, { rating: 5, text: 'x'.repeat(2001) }),
    ).toEqual([VALIDATION_MESSAGES.tooLong(2000)]);
  });

  it('requires a non-blank dispute reason and profile name', async () => {
    expect(await errorsOf(disputeSchema, { reason: '   ' })).toEqual([
      VALIDATION_MESSAGES.REQUIRED,
    ]);
    expect(await errorsOf(profileSchema, { name: '' })).toEqual([
      VALIDATION_MESSAGES.REQUIRED,
    ]);
  });
});
