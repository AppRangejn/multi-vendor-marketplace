import type { Request } from 'express';
import type { Metadata } from 'passport-oauth2';
import { COOKIE } from '#common/constants/index.js';
import { CookieStateStore } from './oauth-state.store.js';

const meta = {} as Metadata;

const requestWith = (cookies: Record<string, string> = {}) => {
  const res = { cookie: vi.fn(), clearCookie: vi.fn() };
  return { req: { cookies, res } as unknown as Request, res };
};

describe('CookieStateStore', () => {
  const store = new CookieStateStore(true);

  it('keeps the arities passport-oauth2 dispatches on', () => {
    expect(store.store.length).toBe(3);
    expect(store.verify.length).toBe(4);
  });

  it('issues a random state in an httpOnly cookie', () => {
    const { req, res } = requestWith();
    const done = vi.fn();
    store.store(req, meta, done);
    const state = done.mock.calls[0][1] as string;
    expect(state).toMatch(/^[\w-]{40,}$/);
    expect(res.cookie).toHaveBeenCalledWith(
      COOKIE.OAUTH_STATE,
      state,
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
      }),
    );
  });

  it('accepts the matching state once and clears the cookie', () => {
    const { req, res } = requestWith({ [COOKIE.OAUTH_STATE]: 'abc' });
    const done = vi.fn();
    store.verify(req, 'abc', meta, done);
    expect(done).toHaveBeenCalledWith(null, true, 'abc');
    expect(res.clearCookie).toHaveBeenCalled();
  });

  it.each([
    ['a different state', { [COOKIE.OAUTH_STATE]: 'abc' }, 'abd'],
    ['no state cookie', {}, 'abc'],
  ])('rejects %s', (_, cookies, state) => {
    const { req } = requestWith(cookies);
    const done = vi.fn();
    store.verify(req, state, meta, done);
    expect(done).toHaveBeenCalledWith(null, false, expect.anything());
  });
});
