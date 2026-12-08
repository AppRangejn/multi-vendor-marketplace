import { describe, expect, it } from 'vitest';
import { VALIDATION_MESSAGES } from '@/constants/messages';
import { loginSchema, registerSchema } from './auth';

const errorsOf = async (
  schema: typeof registerSchema | typeof loginSchema,
  value: object,
) =>
  schema
    .validate(value, { abortEarly: false })
    .then(() => [])
    .catch((error: { errors: string[] }) => error.errors);

describe('auth validation', () => {
  it('accepts a valid login and trims the email', async () => {
    const value = await loginSchema.validate({
      email: '  a@b.co ',
      password: 'x',
    });
    expect(value.email).toBe('a@b.co');
  });

  it('requires login fields', async () => {
    expect(await errorsOf(loginSchema, { email: '', password: '' })).toEqual([
      VALIDATION_MESSAGES.REQUIRED,
      VALIDATION_MESSAGES.REQUIRED,
    ]);
  });

  it('enforces the backend password policy on registration', async () => {
    const base = { name: 'A', email: 'a@b.co' };
    expect(
      await errorsOf(registerSchema, {
        ...base,
        password: 'short',
        confirmPassword: 'short',
      }),
    ).toEqual([VALIDATION_MESSAGES.tooShort(8)]);
    const long = 'x'.repeat(73);
    expect(
      await errorsOf(registerSchema, {
        ...base,
        password: long,
        confirmPassword: long,
      }),
    ).toEqual([VALIDATION_MESSAGES.tooLong(72)]);
  });

  it('rejects mismatched passwords and invalid email', async () => {
    expect(
      await errorsOf(registerSchema, {
        name: 'A',
        email: 'nope',
        password: 'Password1',
        confirmPassword: 'Password2',
      }),
    ).toEqual([
      VALIDATION_MESSAGES.EMAIL,
      VALIDATION_MESSAGES.PASSWORDS_MISMATCH,
    ]);
  });
});
