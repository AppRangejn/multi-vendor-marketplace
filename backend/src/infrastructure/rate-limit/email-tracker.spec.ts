import type { ExecutionContext } from '@nestjs/common';
import { ThrottlePerEmail } from '#common/decorators/throttle-per-email.decorator.js';
import { emailTracker, skipUnlessPerEmail } from './email-tracker.js';

class Probe {
  @ThrottlePerEmail()
  login(): void {}

  other(): void {}
}

const contextFor = (handler: keyof Probe, type = 'http') =>
  ({
    getType: () => type,
    getHandler: () => Probe.prototype[handler],
    getClass: () => Probe,
  }) as unknown as ExecutionContext;

describe('per-email login throttling', () => {
  it('tracks the normalised email and falls back to the ip', async () => {
    expect(
      await emailTracker({ ip: '1.2.3.4', body: { email: ' Bob@Mail.test ' } }),
    ).toBe('email:bob@mail.test');
    expect(await emailTracker({ ip: '1.2.3.4', body: {} })).toBe('ip:1.2.3.4');
    expect(await emailTracker({ body: { email: 42 } })).toBe('ip:unknown');
  });

  it('applies only to routes marked with ThrottlePerEmail', () => {
    expect(skipUnlessPerEmail(contextFor('login'))).toBe(false);
    expect(skipUnlessPerEmail(contextFor('other'))).toBe(true);
    expect(skipUnlessPerEmail(contextFor('login', 'ws'))).toBe(true);
  });
});
