import { object, ref, string } from 'yup';
import { VALIDATION_MESSAGES as M } from '@/constants/messages';
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_POLICY,
  USER_LIMITS,
} from '@/constants/validation';

const email = string()
  .trim()
  .required(M.REQUIRED)
  .email(M.EMAIL)
  .max(EMAIL_MAX_LENGTH, M.tooLong(EMAIL_MAX_LENGTH));

export const loginSchema = object({
  email,
  password: string()
    .required(M.REQUIRED)
    .max(PASSWORD_POLICY.MAX_LENGTH, M.tooLong(PASSWORD_POLICY.MAX_LENGTH)),
});

export const registerSchema = object({
  name: string()
    .trim()
    .required(M.REQUIRED)
    .max(USER_LIMITS.NAME_MAX_LENGTH, M.tooLong(USER_LIMITS.NAME_MAX_LENGTH)),
  email,
  password: string()
    .required(M.REQUIRED)
    .min(PASSWORD_POLICY.MIN_LENGTH, M.tooShort(PASSWORD_POLICY.MIN_LENGTH))
    .max(PASSWORD_POLICY.MAX_LENGTH, M.tooLong(PASSWORD_POLICY.MAX_LENGTH)),
  confirmPassword: string()
    .required(M.REQUIRED)
    .oneOf([ref('password')], M.PASSWORDS_MISMATCH),
});
