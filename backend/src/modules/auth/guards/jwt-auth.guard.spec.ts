import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODE, ROLE } from '#common/constants/index.js';
import { UnauthorizedException } from '#common/exceptions/app.exception.js';
import type { TokenService } from '../services/token.service.js';
import { extractBearerToken, JwtAuthGuard } from './jwt-auth.guard.js';

const contextFor = (
  headers: Record<string, string>,
  isPublic = false,
  optional = false,
) => {
  const request: Record<string, unknown> = { headers };
  const handler = () => undefined;
  if (isPublic) Reflect.defineMetadata('app:is-public', true, handler);
  if (optional) Reflect.defineMetadata('app:optional-auth', true, handler);
  const context = {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
};

const authUser = { id: 'user-1', email: 'a@b.c', roles: [ROLE.CUSTOMER] };

function setup() {
  const tokens = { verifyAccessToken: vi.fn().mockResolvedValue(authUser) };
  return {
    guard: new JwtAuthGuard(new Reflector(), tokens as unknown as TokenService),
    tokens,
  };
}

describe('extractBearerToken', () => {
  it.each([
    ['Bearer abc', 'abc'],
    ['Bearer   abc  ', 'abc'],
    ['Bearer ', undefined],
    ['Basic abc', undefined],
    ['bearer abc', undefined],
    [undefined, undefined],
  ])('extracts %j as %j', (header, expected) => {
    expect(extractBearerToken(header)).toBe(expected);
  });
});

describe('JwtAuthGuard', () => {
  it('lets public routes through without a token', async () => {
    const { guard, tokens } = setup();
    const { context } = contextFor({}, true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(tokens.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects a protected route without a bearer token', async () => {
    const { guard } = setup();
    await expect(
      guard.canActivate(contextFor({}).context),
    ).rejects.toMatchObject({
      code: ERROR_CODE.UNAUTHORIZED,
    });
  });

  it('attaches the verified user to the request', async () => {
    const { guard } = setup();
    const { context, request } = contextFor({ authorization: 'Bearer good' });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual(authUser);
  });

  it('lets optional-auth routes through anonymously', async () => {
    const { guard, tokens } = setup();
    const { context, request } = contextFor({}, true, true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toBeUndefined();
    expect(tokens.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('identifies the viewer on optional-auth routes and rejects a bad token', async () => {
    const { guard, tokens } = setup();
    const { context, request } = contextFor(
      { authorization: 'Bearer good' },
      true,
      true,
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual(authUser);

    tokens.verifyAccessToken.mockRejectedValue(
      new UnauthorizedException('bad', ERROR_CODE.ACCESS_TOKEN_INVALID),
    );
    await expect(
      guard.canActivate(
        contextFor({ authorization: 'Bearer bad' }, true, true).context,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODE.ACCESS_TOKEN_INVALID });
  });

  it('propagates an invalid token error', async () => {
    const { guard, tokens } = setup();
    tokens.verifyAccessToken.mockRejectedValue(
      new UnauthorizedException('bad', ERROR_CODE.ACCESS_TOKEN_INVALID),
    );
    await expect(
      guard.canActivate(contextFor({ authorization: 'Bearer bad' }).context),
    ).rejects.toMatchObject({ code: ERROR_CODE.ACCESS_TOKEN_INVALID });
  });
});
