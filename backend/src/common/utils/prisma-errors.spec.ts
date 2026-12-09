import { Prisma } from '#generated/prisma/client.js';
import { isDatabaseUnavailable, isUniqueViolation } from './prisma-errors.js';

const known = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('db error', {
    code,
    clientVersion: 'test',
  });

describe('isDatabaseUnavailable', () => {
  it.each([
    known('P2028'),
    known('P2024'),
    known('P1001'),
    known('ECONNREFUSED'),
    new Prisma.PrismaClientInitializationError('cannot reach', 'test'),
    Object.assign(new Error('too many clients'), { code: '53300' }),
    new Error('timeout exceeded when trying to connect'),
    new Error('Connection terminated unexpectedly'),
    new AggregateError([
      Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }),
    ]),
  ])('recognises %o', (error) => {
    expect(isDatabaseUnavailable(error)).toBe(true);
  });

  it.each([
    known('P2002'),
    known('P2034'),
    new Error('boom'),
    new AggregateError([new Error('boom')]),
    'ECONNREFUSED',
    null,
  ])('ignores %o', (error) => {
    expect(isDatabaseUnavailable(error)).toBe(false);
  });
});

describe('isUniqueViolation', () => {
  it('matches only P2002', () => {
    expect(isUniqueViolation(known('P2002'))).toBe(true);
    expect(isUniqueViolation(known('P2028'))).toBe(false);
  });
});
