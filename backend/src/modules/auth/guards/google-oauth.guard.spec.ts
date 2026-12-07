import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ERROR_CODE } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import { GoogleOAuthGuard } from './google-oauth.guard.js';

const configWith = (id: string, secret: string) =>
  ({
    get: (key: string) =>
      ({ GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret })[key],
  }) as unknown as ConfigService<Env, true>;

describe('GoogleOAuthGuard', () => {
  it('answers 503 when Google credentials are not configured', () => {
    const guard = new GoogleOAuthGuard(configWith('', ''));
    expect(() => guard.canActivate({} as ExecutionContext)).toThrow(
      expect.objectContaining({
        code: ERROR_CODE.OAUTH_PROVIDER_DISABLED,
        status: 503,
      }),
    );
  });

  it('maps a failed passport result to OAUTH_FAILED', () => {
    const guard = new GoogleOAuthGuard(configWith('id', 'secret'));
    expect(() => guard.handleRequest(null, false)).toThrow(
      expect.objectContaining({ code: ERROR_CODE.OAUTH_FAILED }),
    );
  });
});
