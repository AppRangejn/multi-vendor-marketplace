import { describe, expect, it } from 'vitest';
import {
  ERROR_MESSAGES,
  NETWORK_ERROR_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
} from '@/constants/messages';
import { errorMessage, fieldErrors } from './api-error';

const apiError = (code: string, details?: unknown) => ({
  status: 400,
  data: { statusCode: 400, code, message: code, details },
});

describe('api-error', () => {
  it('maps backend codes, network and unknown errors to messages', () => {
    expect(errorMessage(apiError('INVALID_CREDENTIALS'))).toBe(
      ERROR_MESSAGES.INVALID_CREDENTIALS,
    );
    expect(errorMessage({ status: 'FETCH_ERROR', error: 'x' })).toBe(
      NETWORK_ERROR_MESSAGE,
    );
    expect(errorMessage(apiError('SOMETHING_NEW'))).toBe(UNKNOWN_ERROR_MESSAGE);
    expect(errorMessage(new Error('boom'))).toBe(UNKNOWN_ERROR_MESSAGE);
  });

  it('extracts field errors from validation details', () => {
    const error = apiError('VALIDATION_FAILED', [
      { field: 'email', errors: ['taken', 'bad'] },
    ]);
    expect(fieldErrors(error)).toEqual({ email: 'taken, bad' });
    expect(fieldErrors(apiError('EMAIL_TAKEN'))).toEqual({});
  });
});
