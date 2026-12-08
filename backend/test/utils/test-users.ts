import type { INestApplication } from '@nestjs/common';
import { hash } from 'argon2';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { Role } from '../../src/common/constants/index.js';
import type { PrismaService } from '../../src/infrastructure/database/prisma.service.js';

export const TEST_PASSWORD = 'Password123!';

let passwordHash: Promise<string> | undefined;

export interface TestUser {
  id: string;
  email: string;
  token: string;
  auth: { Authorization: string };
}

export async function createUser(
  app: INestApplication<App>,
  prisma: PrismaService,
  email: string,
  roles: Role[],
): Promise<TestUser> {
  passwordHash ??= hash(TEST_PASSWORD);
  const user = await prisma.user.create({
    data: {
      email,
      name: email.split('@')[0],
      roles,
      passwordHash: await passwordHash,
    },
  });
  return { id: user.id, email, ...(await login(app, email)) };
}

export async function login(
  app: INestApplication<App>,
  email: string,
): Promise<Pick<TestUser, 'token' | 'auth'>> {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password: TEST_PASSWORD })
    .expect(200);
  const token = (res.body as { accessToken: string }).accessToken;
  return { token, auth: { Authorization: `Bearer ${token}` } };
}
