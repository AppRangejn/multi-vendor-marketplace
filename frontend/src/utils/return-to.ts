import { RETURN_TO_STORAGE_KEY, ROUTES } from '@/constants/routes';

export const safeReturnTo = (value: unknown): string =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : ROUTES.HOME;

export const rememberReturnTo = (path: string): void =>
  sessionStorage.setItem(RETURN_TO_STORAGE_KEY, safeReturnTo(path));

export const readReturnTo = (): string =>
  safeReturnTo(sessionStorage.getItem(RETURN_TO_STORAGE_KEY));

export const clearReturnTo = (): void =>
  sessionStorage.removeItem(RETURN_TO_STORAGE_KEY);
