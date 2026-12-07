import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import type {
  Metadata,
  StateStore,
  StateStoreStoreCallback,
  StateStoreVerifyCallback,
} from 'passport-oauth2';
import {
  AUTH,
  COOKIE,
  OAUTH_STATE_COOKIE_PATH,
} from '#common/constants/index.js';

const safeEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

const pickCallback = <T>(metaOrCallback: unknown, callback?: T): T =>
  (typeof metaOrCallback === 'function' ? metaOrCallback : callback) as T;

export class CookieStateStore implements StateStore {
  constructor(private readonly secureCookie: boolean) {}

  store(req: Request, callback: StateStoreStoreCallback): void;
  store(req: Request, meta: Metadata, callback: StateStoreStoreCallback): void;
  store(
    req: Request,
    metaOrCallback: Metadata | StateStoreStoreCallback,
    callback?: StateStoreStoreCallback,
  ): void {
    const done = pickCallback(metaOrCallback, callback);
    const state = randomBytes(AUTH.OAUTH_STATE_BYTES).toString('base64url');
    req.res?.cookie(COOKIE.OAUTH_STATE, state, {
      httpOnly: true,
      secure: this.secureCookie,
      sameSite: 'lax',
      path: OAUTH_STATE_COOKIE_PATH,
      maxAge: AUTH.OAUTH_STATE_TTL_MS,
    });
    done(null, state);
  }

  verify(req: Request, state: string, callback: StateStoreVerifyCallback): void;
  verify(
    req: Request,
    state: string,
    meta: Metadata,
    callback: StateStoreVerifyCallback,
  ): void;
  verify(
    req: Request,
    state: string,
    metaOrCallback: Metadata | StateStoreVerifyCallback,
    callback?: StateStoreVerifyCallback,
  ): void {
    const done = pickCallback(metaOrCallback, callback);
    const expected = (req.cookies as Record<string, unknown> | undefined)?.[
      COOKIE.OAUTH_STATE
    ];
    req.res?.clearCookie(COOKIE.OAUTH_STATE, { path: OAUTH_STATE_COOKIE_PATH });

    const valid =
      typeof expected === 'string' &&
      typeof state === 'string' &&
      safeEqual(expected, state);
    done(null, valid, valid ? state : { message: 'Invalid OAuth state' });
  }
}
