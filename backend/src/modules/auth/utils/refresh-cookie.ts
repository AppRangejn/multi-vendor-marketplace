import type { CookieOptions, Request, Response } from 'express';
import { COOKIE, REFRESH_COOKIE_PATH } from '#common/constants/index.js';
import type { ClientMeta } from '#common/types/auth-user.interface.js';

const USER_AGENT_MAX_LENGTH = 512;

const baseOptions = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  secure,
  sameSite: 'lax',
  path: REFRESH_COOKIE_PATH,
});

export const setRefreshCookie = (
  res: Response,
  token: string,
  maxAgeMs: number,
  secure: boolean,
): void => {
  res.cookie(COOKIE.REFRESH_TOKEN, token, {
    ...baseOptions(secure),
    maxAge: maxAgeMs,
  });
};

export const clearRefreshCookie = (res: Response, secure: boolean): void => {
  res.clearCookie(COOKIE.REFRESH_TOKEN, baseOptions(secure));
};

export const readRefreshCookie = (req: Request): string | undefined => {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[
    COOKIE.REFRESH_TOKEN
  ];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
};

export const clientMetaOf = (req: Request): ClientMeta => ({
  userAgent: req.headers['user-agent']?.slice(0, USER_AGENT_MAX_LENGTH),
  ip: req.ip,
});
