import { RETURN_TO_STORAGE_KEY, ROUTES } from '@/constants/routes';

const FIRST_PRINTABLE_CODE = 0x20;
const DELETE_CODE = 0x7f;

const hasUnsafeChars = (path: string): boolean =>
  [...path].some((char) => {
    const code = char.codePointAt(0) ?? 0;
    return char === '\\' || code < FIRST_PRINTABLE_CODE || code === DELETE_CODE;
  });

export const safeReturnTo = (value: unknown): string =>
  typeof value === 'string' &&
  value.startsWith('/') &&
  !value.startsWith('//') &&
  !hasUnsafeChars(value)
    ? value
    : ROUTES.HOME;

export const rememberReturnTo = (path: string): void =>
  sessionStorage.setItem(RETURN_TO_STORAGE_KEY, safeReturnTo(path));

export const readReturnTo = (): string =>
  safeReturnTo(sessionStorage.getItem(RETURN_TO_STORAGE_KEY));

export const clearReturnTo = (): void =>
  sessionStorage.removeItem(RETURN_TO_STORAGE_KEY);
