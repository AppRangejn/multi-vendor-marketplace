export const ROLE = {
  CUSTOMER: 'CUSTOMER',
  SELLER: 'SELLER',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof ROLE)[keyof typeof ROLE];

export const DEFAULT_ROLES: readonly Role[] = [ROLE.CUSTOMER];
