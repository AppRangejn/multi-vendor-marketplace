import type { ArgumentsHost } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ERROR_CODE } from '#common/constants/index.js';
import { ServiceUnavailableException } from '#common/exceptions/app.exception.js';
import type { Env } from '#config/env.schema.js';
import { OAuthRedirectFilter } from './oauth-redirect.filter.js';

const config = {
  get: () => 'http://localhost:8080',
} as unknown as ConfigService<Env, true>;

const hostWith = (redirect: ReturnType<typeof vi.fn>) =>
  ({
    switchToHttp: () => ({ getResponse: () => ({ redirect }) }),
  }) as unknown as ArgumentsHost;

describe('OAuthRedirectFilter', () => {
  it('sends the app error code back to the frontend callback', () => {
    const redirect = vi.fn();
    new OAuthRedirectFilter(config).catch(
      new ServiceUnavailableException(
        'Google sign-in is not configured',
        ERROR_CODE.OAUTH_PROVIDER_DISABLED,
      ),
      hostWith(redirect),
    );
    expect(redirect).toHaveBeenCalledWith(
      'http://localhost:8080/auth/callback?error=OAUTH_PROVIDER_DISABLED',
    );
  });

  it('hides unexpected errors behind OAUTH_FAILED', () => {
    const redirect = vi.fn();
    new OAuthRedirectFilter(config).catch(
      new Error('boom'),
      hostWith(redirect),
    );
    expect(redirect).toHaveBeenCalledWith(
      'http://localhost:8080/auth/callback?error=OAUTH_FAILED',
    );
  });
});
