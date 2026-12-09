import { number, object } from 'yup';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import { PRODUCT_LIMITS } from '@/constants/validation';
import { formatMoney, toMajor } from '@/utils/money';

const MAX_MAJOR = toMajor(PRODUCT_LIMITS.MAX_PRICE);

const price = number()
  .transform((value: number, original: unknown) =>
    original === '' || original === null ? undefined : value,
  )
  .typeError(M.NUMBER)
  .min(0, M.NOT_NEGATIVE)
  .max(MAX_MAJOR, M.tooBig(formatMoney(PRODUCT_LIMITS.MAX_PRICE)))
  .optional();

export const priceRangeSchema = object({
  min: price,
  max: price.test('range', M.PRICE_RANGE, function check(max) {
    const { min } = this.parent as { min?: number };
    return max === undefined || min === undefined || min <= max;
  }),
});
