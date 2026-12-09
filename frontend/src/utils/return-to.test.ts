import { afterEach, describe, expect, it } from 'vitest';
import {
  clearReturnTo,
  readReturnTo,
  rememberReturnTo,
  safeReturnTo,
} from './return-to';

describe('return-to', () => {
  afterEach(() => sessionStorage.clear());

  it('allows only same-origin relative paths', () => {
    expect(safeReturnTo('/seller?tab=1')).toBe('/seller?tab=1');
    expect(safeReturnTo('//evil.test')).toBe('/');
    expect(safeReturnTo('https://evil.test')).toBe('/');
    expect(safeReturnTo('/\\evil.test')).toBe('/');
    expect(safeReturnTo('/\tevil.test')).toBe('/');
    expect(safeReturnTo('/\n/evil.test')).toBe('/');
    expect(safeReturnTo(undefined)).toBe('/');
  });

  it('remembers and clears the path across the OAuth redirect', () => {
    rememberReturnTo('/account');
    expect(readReturnTo()).toBe('/account');
    clearReturnTo();
    expect(readReturnTo()).toBe('/');
  });
});
