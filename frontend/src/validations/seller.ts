import { array, boolean, mixed, number, object, string } from 'yup';
import { PRODUCT_TYPE, type ProductType } from '@/constants/catalog';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import {
  PRODUCT_FORM_LIMITS as P,
  PRODUCT_LIMITS,
  SELLER_LIMITS as S,
} from '@/constants/validation';
import { formatMoney, moneyInput, toMajor } from '@/utils/money';

const blankToUndefined = (value: number, original: unknown) =>
  original === '' || original === null || original === undefined
    ? undefined
    : value;

const hasKopiykas = (value: number | undefined) =>
  value === undefined || Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

const money = (minMinor: number) =>
  number()
    .transform(moneyInput)
    .typeError(M.NUMBER)
    .test('kopiykas', M.KOPIYKAS, hasKopiykas)
    .min(toMajor(minMinor), M.minAmount(formatMoney(minMinor)))
    .max(
      toMajor(PRODUCT_LIMITS.MAX_PRICE),
      M.tooBig(formatMoney(PRODUCT_LIMITS.MAX_PRICE)),
    );

const localDate = () =>
  string().test(
    'date',
    M.DATE,
    (value) => !value || !Number.isNaN(Date.parse(value)),
  );

const ms = (value: string | undefined) =>
  value ? Date.parse(value) : Number.NaN;

export const sellerApplicationSchema = object({
  storeName: string()
    .trim()
    .required(M.REQUIRED)
    .min(S.STORE_NAME_MIN_LENGTH, M.tooShortText(S.STORE_NAME_MIN_LENGTH))
    .max(S.STORE_NAME_MAX_LENGTH, M.tooLong(S.STORE_NAME_MAX_LENGTH)),
  description: string()
    .trim()
    .max(
      S.STORE_DESCRIPTION_MAX_LENGTH,
      M.tooLong(S.STORE_DESCRIPTION_MAX_LENGTH),
    ),
});

const isFixed = (type: ProductType) => type === PRODUCT_TYPE.FIXED_PRICE;
const isAuction = (type: ProductType) => type === PRODUCT_TYPE.AUCTION;

export const productFormSchema = (options: { auctionLocked?: boolean } = {}) =>
  object({
    type: mixed<ProductType>().oneOf(Object.values(PRODUCT_TYPE)).required(),
    categoryId: string().required(M.REQUIRED),
    title: string()
      .trim()
      .required(M.REQUIRED)
      .max(P.TITLE_MAX_LENGTH, M.tooLong(P.TITLE_MAX_LENGTH)),
    description: string()
      .trim()
      .required(M.REQUIRED)
      .max(P.DESCRIPTION_MAX_LENGTH, M.tooLong(P.DESCRIPTION_MAX_LENGTH)),
    price: money(1).when('type', {
      is: isFixed,
      then: (schema) => schema.required(M.REQUIRED),
      otherwise: (schema) => schema.strip(),
    }),
    stock: number()
      .transform(blankToUndefined)
      .typeError(M.NUMBER)
      .integer(M.INTEGER)
      .min(0, M.NOT_NEGATIVE)
      .max(P.MAX_STOCK)
      .when('type', {
        is: isFixed,
        then: (schema) => schema.required(M.REQUIRED),
        otherwise: (schema) => schema.strip(),
      }),
    startPrice: money(1).when('type', {
      is: (type: ProductType) => isAuction(type) && !options.auctionLocked,
      then: (schema) => schema.required(M.REQUIRED),
      otherwise: (schema) => schema.strip(),
    }),
    bidStep: money(P.MIN_BID_STEP).when('type', {
      is: (type: ProductType) => isAuction(type) && !options.auctionLocked,
      then: (schema) => schema.required(M.REQUIRED),
      otherwise: (schema) => schema.strip(),
    }),
    startsAt: localDate().when('type', {
      is: (type: ProductType) => isAuction(type) && !options.auctionLocked,
      then: (schema) => schema,
      otherwise: (schema) => schema.strip(),
    }),
    endsAt: localDate().when('type', {
      is: (type: ProductType) => isAuction(type) && !options.auctionLocked,
      then: (schema) =>
        schema
          .required(M.DATE)
          .test('future', M.FUTURE, (value) => ms(value) > Date.now())
          .test('after-start', M.ENDS_AFTER_START, function check(value) {
            const start = ms((this.parent as { startsAt?: string }).startsAt);
            return Number.isNaN(start) || ms(value) > start;
          })
          .test('min-duration', M.minDuration, function check(value) {
            const start = ms((this.parent as { startsAt?: string }).startsAt);
            const from = Number.isNaN(start) ? Date.now() : start;
            return ms(value) - from >= P.MIN_AUCTION_MS;
          })
          .test('max-duration', M.maxDuration, function check(value) {
            const start = ms((this.parent as { startsAt?: string }).startsAt);
            const from = Number.isNaN(start) ? Date.now() : start;
            return ms(value) - from <= P.MAX_AUCTION_MS;
          }),
      otherwise: (schema) => schema.strip(),
    }),
  });

export const relistSchema = object({
  endsAt: localDate()
    .required(M.DATE)
    .test(
      'future',
      M.FUTURE,
      (value) => ms(value) - Date.now() >= P.MIN_AUCTION_MS,
    )
    .test(
      'max-duration',
      M.maxDuration,
      (value) => ms(value) - Date.now() <= P.MAX_AUCTION_MS,
    ),
  startPrice: money(1).optional(),
  bidStep: money(P.MIN_BID_STEP).optional(),
});

export const cancelSellerOrderSchema = object({
  reason: string()
    .trim()
    .required(M.REQUIRED)
    .max(S.CANCEL_REASON_MAX_LENGTH, M.tooLong(S.CANCEL_REASON_MAX_LENGTH)),
});

export const refundSchema = object({
  reason: string()
    .trim()
    .required(M.REQUIRED)
    .max(S.REFUND_REASON_MAX_LENGTH, M.tooLong(S.REFUND_REASON_MAX_LENGTH)),
  restock: boolean(),
  quantities: array(number().integer().min(0).required()).test(
    'some',
    M.PICK_ITEMS,
    (values) => (values ?? []).some((value) => value > 0),
  ),
});
