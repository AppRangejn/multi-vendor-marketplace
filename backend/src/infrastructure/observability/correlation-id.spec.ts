import type { IncomingMessage } from 'node:http';
import { CORRELATION_ID_MAX_LENGTH } from '#common/constants/index.js';
import { resolveCorrelationId } from './observability.module.js';

const req = (value?: string) =>
  ({
    headers: value === undefined ? {} : { 'x-correlation-id': value },
  }) as IncomingMessage;

describe('resolveCorrelationId', () => {
  it('keeps a correlation id sent by the caller', () => {
    expect(resolveCorrelationId(req('abc-123'))).toBe('abc-123');
  });

  it.each([undefined, '', 'x'.repeat(CORRELATION_ID_MAX_LENGTH + 1)])(
    'generates a uuid for %o',
    (value) => {
      expect(resolveCorrelationId(req(value))).toMatch(/^[0-9a-f-]{36}$/);
    },
  );
});
