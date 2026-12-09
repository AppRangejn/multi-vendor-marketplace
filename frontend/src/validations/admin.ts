import { array, boolean, mixed, number, object, string } from 'yup';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import { DISPUTE_RESOLUTION, type DisputeResolution } from '@/constants/orders';
import { ADMIN_LIMITS as A, SLUG_PATTERN } from '@/constants/validation';
import { daysBetween } from '@/utils/period';

export const reasonSchema = (max: number) =>
  object({
    reason: string().trim().required(M.REQUIRED).max(max, M.tooLong(max)),
  });

export const categorySchema = object({
  name: string()
    .trim()
    .required(M.REQUIRED)
    .max(A.CATEGORY_NAME_MAX_LENGTH, M.tooLong(A.CATEGORY_NAME_MAX_LENGTH)),
  slug: string()
    .trim()
    .max(A.CATEGORY_SLUG_MAX_LENGTH, M.tooLong(A.CATEGORY_SLUG_MAX_LENGTH))
    .matches(SLUG_PATTERN, { message: M.SLUG, excludeEmptyString: true }),
  parentId: string(),
});

export const periodSchema = object({
  from: string().required(M.REQUIRED),
  to: string()
    .required(M.REQUIRED)
    .test('order', M.DATE_RANGE, function check(value) {
      const { from } = this.parent as { from?: string };
      return !from || !value || from <= value;
    })
    .test('length', M.maxPeriod(A.MAX_PERIOD_DAYS), function check(value) {
      const { from } = this.parent as { from?: string };
      return !from || !value || daysBetween(from, value) <= A.MAX_PERIOD_DAYS;
    }),
});

export const resolveDisputeSchema = object({
  resolution: mixed<DisputeResolution>()
    .oneOf(Object.values(DISPUTE_RESOLUTION))
    .required(M.REQUIRED),
  note: string()
    .trim()
    .required(M.REQUIRED)
    .max(A.DISPUTE_NOTE_MAX_LENGTH, M.tooLong(A.DISPUTE_NOTE_MAX_LENGTH)),
  restock: boolean(),
  quantities: array(number().integer().min(0).required()).when('resolution', {
    is: DISPUTE_RESOLUTION.PARTIAL_REFUND,
    then: (schema) =>
      schema.test('some', M.PICK_ITEMS, (values) =>
        (values ?? []).some((value) => value > 0),
      ),
  }),
});
