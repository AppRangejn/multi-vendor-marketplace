import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH, METADATA_KEY } from '#common/constants/index.js';
import { UnauthorizedException } from '#common/exceptions/app.exception.js';
import type { AuthenticatedRequest } from '#common/types/auth-user.interface.js';
import { TokenService } from '../services/token.service.js';

const BEARER_PREFIX = `${AUTH.TOKEN_TYPE} `;

export const extractBearerToken = (
  header: string | undefined,
): string | undefined => {
  if (!header?.startsWith(BEARER_PREFIX)) return undefined;
  const token = header.slice(BEARER_PREFIX.length).trim();
  return token || undefined;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      METADATA_KEY.IS_PUBLIC,
      targets,
    );
    const optional = this.reflector.getAllAndOverride<boolean | undefined>(
      METADATA_KEY.OPTIONAL_AUTH,
      targets,
    );
    if (isPublic && !optional) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      if (optional) return true;
      throw new UnauthorizedException('Missing bearer token');
    }

    request.user = await this.tokens.verifyAccessToken(token);
    return true;
  }
}
