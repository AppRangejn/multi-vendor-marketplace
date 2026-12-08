import type { AuthResponse } from '@/types/auth';

export const authResponse = (accessToken = 'access-1'): AuthResponse => ({
  accessToken,
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: 'user-1',
    email: 'buyer@example.test',
    name: 'Buyer',
    roles: ['CUSTOMER'],
    emailVerified: true,
    hasPassword: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
});
