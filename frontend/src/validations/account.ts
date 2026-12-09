import { number, object, string } from 'yup';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import {
  DISPUTE_RULES,
  REVIEW_RULES,
  USER_LIMITS,
} from '@/constants/validation';

export const reviewSchema = object({
  rating: number()
    .typeError('Оберіть оцінку')
    .required('Оберіть оцінку')
    .integer()
    .min(REVIEW_RULES.MIN_RATING, 'Оберіть оцінку')
    .max(REVIEW_RULES.MAX_RATING),
  text: string()
    .trim()
    .max(REVIEW_RULES.TEXT_MAX_LENGTH, M.tooLong(REVIEW_RULES.TEXT_MAX_LENGTH)),
});

export const disputeSchema = object({
  reason: string()
    .trim()
    .required(M.REQUIRED)
    .max(
      DISPUTE_RULES.REASON_MAX_LENGTH,
      M.tooLong(DISPUTE_RULES.REASON_MAX_LENGTH),
    ),
});

export const profileSchema = object({
  name: string()
    .trim()
    .required(M.REQUIRED)
    .max(USER_LIMITS.NAME_MAX_LENGTH, M.tooLong(USER_LIMITS.NAME_MAX_LENGTH)),
});
