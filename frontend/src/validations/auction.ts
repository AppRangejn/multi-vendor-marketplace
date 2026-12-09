import { number, object } from 'yup';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import { PRODUCT_LIMITS } from '@/constants/validation';
import { formatMoney, toMajor, toMinor } from '@/utils/money';

export const bidSchema = (minNextBid: number) =>
  object({
    amount: number()
      .transform((value: number, original: unknown) =>
        original === '' || original === null ? undefined : value,
      )
      .typeError(M.NUMBER)
      .required(M.REQUIRED)
      .test(
        'kopiykas',
        M.KOPIYKAS,
        (value) =>
          value === undefined ||
          Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
      )
      .min(toMajor(minNextBid), M.minAmount(formatMoney(minNextBid)))
      .max(
        toMajor(PRODUCT_LIMITS.MAX_PRICE),
        M.tooBig(formatMoney(PRODUCT_LIMITS.MAX_PRICE)),
      ),
  });

export const bidAmountToMinor = (amount: number): number => toMinor(amount);
