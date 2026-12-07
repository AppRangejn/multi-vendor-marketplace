import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ERROR_CODE,
  METADATA_KEY,
  ROLE,
  type Role,
} from '#common/constants/index.js';
import { RolesGuard } from './roles.guard.js';

const contextFor = (required: Role[] | undefined, roles?: Role[]) => {
  const handler = () => undefined;
  if (required) Reflect.defineMetadata(METADATA_KEY.ROLES, required, handler);
  const user = roles ? { id: 'u', email: 'a@b.c', roles } : undefined;
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
};

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows routes without role requirements', () => {
    expect(guard.canActivate(contextFor(undefined))).toBe(true);
  });

  it('allows a user holding any of the required roles', () => {
    expect(
      guard.canActivate(
        contextFor([ROLE.SELLER, ROLE.ADMIN], [ROLE.CUSTOMER, ROLE.SELLER]),
      ),
    ).toBe(true);
  });

  it('forbids a user without the required role', () => {
    expect(() =>
      guard.canActivate(contextFor([ROLE.ADMIN], [ROLE.CUSTOMER])),
    ).toThrow(expect.objectContaining({ code: ERROR_CODE.FORBIDDEN }));
  });

  it('rejects an anonymous request to a role-protected route', () => {
    expect(() => guard.canActivate(contextFor([ROLE.ADMIN]))).toThrow(
      expect.objectContaining({ code: ERROR_CODE.UNAUTHORIZED }),
    );
  });
});
