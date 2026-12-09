export const ROLE = {
  CUSTOMER: 'CUSTOMER',
  SELLER: 'SELLER',
  ADMIN: 'ADMIN',
} as const;

export type Role = (typeof ROLE)[keyof typeof ROLE];

export const ROLE_LABEL: Readonly<Record<Role, string>> = {
  [ROLE.CUSTOMER]: 'Покупець',
  [ROLE.SELLER]: 'Продавець',
  [ROLE.ADMIN]: 'Адміністратор',
};
