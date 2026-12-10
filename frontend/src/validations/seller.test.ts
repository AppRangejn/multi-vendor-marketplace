import { describe, expect, it } from 'vitest';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import { toLocalInput } from '@/utils/datetime';
import {
  productFormSchema,
  refundSchema,
  sellerApplicationSchema,
} from './seller';

const HOUR = 60 * 60 * 1000;
const local = (offset: number) =>
  toLocalInput(new Date(Date.now() + offset).toISOString());

const base = {
  categoryId: 'c1',
  title: 'Лампа',
  description: 'Опис',
  price: '',
  stock: '',
  startPrice: '',
  bidStep: '',
  startsAt: '',
  endsAt: '',
};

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

describe('sellerApplicationSchema', () => {
  it('requires a store name of at least two characters', async () => {
    expect(
      await errorsOf(sellerApplicationSchema, {
        storeName: ' a ',
        description: '',
      }),
    ).toEqual([M.tooShortText(2)]);
    expect(
      await errorsOf(sellerApplicationSchema, {
        storeName: 'Світло',
        description: '',
      }),
    ).toEqual([]);
  });
});

describe('productFormSchema', () => {
  const schema = productFormSchema();

  it('requires price and stock for a fixed-price product', async () => {
    const errors = await errorsOf(schema, { ...base, type: 'FIXED_PRICE' });
    expect(errors).toHaveLength(2);
    expect(
      await errorsOf(schema, {
        ...base,
        type: 'FIXED_PRICE',
        price: '25.50',
        stock: '3',
      }),
    ).toEqual([]);
  });

  it('accepts a comma as the decimal separator', async () => {
    expect(
      await errorsOf(schema, {
        ...base,
        type: 'FIXED_PRICE',
        price: '1234,50',
        stock: '3',
      }),
    ).toEqual([]);
    expect(
      await errorsOf(schema, {
        ...base,
        type: 'FIXED_PRICE',
        price: '1,005',
        stock: '3',
      }),
    ).toEqual([M.KOPIYKAS]);
  });

  it('rejects fractions of a kopiyka and fractional stock', async () => {
    const errors = await errorsOf(schema, {
      ...base,
      type: 'FIXED_PRICE',
      price: '1.005',
      stock: '1.5',
    });
    expect(errors).toEqual([M.KOPIYKAS, M.INTEGER]);
  });

  it('validates the auction schedule', async () => {
    const auction = {
      ...base,
      type: 'AUCTION',
      startPrice: '100',
      bidStep: '1',
    };
    expect(
      await errorsOf(schema, { ...auction, endsAt: local(-HOUR) }),
    ).toContain(M.FUTURE);
    expect(
      await errorsOf(schema, {
        ...auction,
        startsAt: local(2 * HOUR),
        endsAt: local(HOUR),
      }),
    ).toContain(M.ENDS_AFTER_START);
    expect(
      await errorsOf(schema, { ...auction, endsAt: local(40 * 24 * HOUR) }),
    ).toContain(M.maxDuration);
    expect(
      await errorsOf(schema, { ...auction, endsAt: local(24 * HOUR) }),
    ).toEqual([]);
  });

  it('does not ask for locked auction terms', async () => {
    expect(
      await errorsOf(productFormSchema({ auctionLocked: true }), {
        ...base,
        type: 'AUCTION',
      }),
    ).toEqual([]);
  });
});

describe('refundSchema', () => {
  it('needs at least one item to refund', async () => {
    expect(
      await errorsOf(refundSchema, {
        reason: 'Брак',
        restock: true,
        quantities: [0, 0],
      }),
    ).toEqual([M.PICK_ITEMS]);
    expect(
      await errorsOf(refundSchema, {
        reason: 'Брак',
        restock: true,
        quantities: [0, 1],
      }),
    ).toEqual([]);
  });
});
