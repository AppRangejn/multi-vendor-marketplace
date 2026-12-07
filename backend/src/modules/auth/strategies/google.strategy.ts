import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { type Profile, Strategy } from 'passport-google-oauth20';
import { AUTH } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import type { User } from '#generated/prisma/client.js';
import { GoogleAuthService } from '../services/google-auth.service.js';
import { CookieStateStore } from './oauth-state.store.js';

export const isGoogleConfigured = (config: ConfigService<Env, true>) =>
  Boolean(
    config.get('GOOGLE_CLIENT_ID', { infer: true }) &&
    config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
  );

@Injectable()
export class GoogleStrategy extends PassportStrategy(
  Strategy,
  AUTH.GOOGLE_STRATEGY,
) {
  constructor(
    config: ConfigService<Env, true>,
    private readonly googleAuth: GoogleAuthService,
  ) {
    super({
      clientID: config.get('GOOGLE_CLIENT_ID', { infer: true }),
      clientSecret: config.get('GOOGLE_CLIENT_SECRET', { infer: true }),
      callbackURL: config.get('GOOGLE_CALLBACK_URL', { infer: true }),
      scope: [...AUTH.GOOGLE_SCOPES],
      store: new CookieStateStore(config.get('COOKIE_SECURE', { infer: true })),
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<User> {
    const email = profile.emails?.[0];
    return this.googleAuth.resolveUser({
      providerUserId: profile.id,
      email: email?.value,
      emailVerified: email?.verified === true,
      name: profile.displayName ?? '',
    });
  }
}
