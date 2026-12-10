import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { APP_NAME, AUTH } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';
import { RealtimePublisherModule } from '#infrastructure/realtime/realtime-publisher.module.js';
import { UsersModule } from '#modules/users/users.module.js';
import { AuthController } from './controllers/auth.controller.js';
import { EmailVerificationController } from './controllers/email-verification.controller.js';
import { PasswordController } from './controllers/password.controller.js';
import { GoogleOAuthGuard } from './guards/google-oauth.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { EmailVerificationTokensRepository } from './repositories/email-verification-tokens.repository.js';
import { AuthIdentitiesRepository } from './repositories/auth-identities.repository.js';
import { RefreshTokensRepository } from './repositories/refresh-tokens.repository.js';
import { AccessRevocationService } from './services/access-revocation.service.js';
import { AuthService } from './services/auth.service.js';
import { EmailVerificationService } from './services/email-verification.service.js';
import { GoogleAuthService } from './services/google-auth.service.js';
import { TokenService } from './services/token.service.js';
import {
  GoogleStrategy,
  isGoogleConfigured,
} from './strategies/google.strategy.js';

@Module({
  imports: [
    UsersModule,
    RealtimePublisherModule,
    PassportModule.register({ session: false }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: {
          algorithm: AUTH.JWT_ALGORITHM,
          expiresIn: config.get('JWT_ACCESS_TTL', { infer: true }),
          issuer: APP_NAME,
        },
        verifyOptions: {
          algorithms: [AUTH.JWT_ALGORITHM],
          issuer: APP_NAME,
        },
      }),
    }),
  ],
  controllers: [
    AuthController,
    EmailVerificationController,
    PasswordController,
  ],
  providers: [
    AuthService,
    TokenService,
    AccessRevocationService,
    GoogleAuthService,
    RefreshTokensRepository,
    AuthIdentitiesRepository,
    EmailVerificationTokensRepository,
    EmailVerificationService,
    JwtAuthGuard,
    GoogleOAuthGuard,
    {
      provide: GoogleStrategy,
      inject: [ConfigService, GoogleAuthService],
      useFactory: (
        config: ConfigService<Env, true>,
        googleAuth: GoogleAuthService,
      ) =>
        isGoogleConfigured(config)
          ? new GoogleStrategy(config, googleAuth)
          : null,
    },
  ],
  exports: [TokenService, JwtAuthGuard],
})
export class AuthModule {}
