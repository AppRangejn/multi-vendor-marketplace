import { describe, expect, it } from 'vitest';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import {
  categorySchema,
  periodSchema,
  reasonSchema,
  resolveDisputeSchema,
} from './admin';

const errorsOf = async (
  schema: { validate: (v: unknown, o: object) => Promise<unknown> },
  value: unknown,
) => {
  try {
    await schema.validate(value, { abortEarly: false });
    return [];
  } catch (error) {
    return (error as { errors: string[] }).errors;
  }
};

describe('admin validations', () => {
  it('requires a non-blank reason within the limit', async () => {
    expect(await errorsOf(reasonSchema(5), { reason: '   ' })).toEqual([
      M.REQUIRED,
    ]);
    expect(await errorsOf(reasonSchema(5), { reason: 'занадто' })).toEqual([
      M.tooLong(5),
    ]);
  });

  it('accepts an empty slug but rejects a malformed one', async () => {
    expect(
      await errorsOf(categorySchema, { name: 'Дім', slug: '', parentId: '' }),
    ).toEqual([]);
    expect(
      await errorsOf(categorySchema, {
        name: 'Дім',
        slug: 'Дім та сад',
        parentId: '',
      }),
    ).toEqual([M.SLUG]);
    expect(
      await errorsOf(categorySchema, {
        name: 'Дім',
        slug: 'home-and-garden',
        parentId: '',
      }),
    ).toEqual([]);
  });

  it('checks the order and length of a period', async () => {
    expect(
      await errorsOf(periodSchema, { from: '2026-12-09', to: '2026-12-01' }),
    ).toEqual([M.DATE_RANGE]);
    expect(
      await errorsOf(periodSchema, { from: '2024-01-01', to: '2026-12-01' }),
    ).toEqual([M.maxPeriod(366)]);
    expect(
      await errorsOf(periodSchema, { from: '2026-11-10', to: '2026-12-09' }),
    ).toEqual([]);
  });

  it('needs items only for a partial refund', async () => {
    const base = { note: 'Підтверджено', restock: false, quantities: [0, 0] };
    expect(
      await errorsOf(resolveDisputeSchema, {
        ...base,
        resolution: 'FULL_REFUND',
      }),
    ).toEqual([]);
    expect(
      await errorsOf(resolveDisputeSchema, {
        ...base,
        resolution: 'PARTIAL_REFUND',
      }),
    ).toEqual([M.PICK_ITEMS]);
    expect(
      await errorsOf(resolveDisputeSchema, {
        ...base,
        resolution: 'PARTIAL_REFUND',
        quantities: [0, 1],
      }),
    ).toEqual([]);
  });
});
