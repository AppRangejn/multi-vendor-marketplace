import {
  ERROR_CODE,
  ERROR_MESSAGES,
  NETWORK_ERROR_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
  VALIDATION_MESSAGES,
} from '@/constants/messages';
import type { ApiError, ValidationErrorDetail } from '@/types/api';

type QueryError = unknown;

const statusOf = (error: QueryError): unknown =>
  typeof error === 'object' && error !== null && 'status' in error
    ? error.status
    : undefined;

const isApiError = (value: unknown): value is ApiError =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as ApiError).code === 'string' &&
  typeof (value as ApiError).statusCode === 'number';

export const toApiError = (error: QueryError): ApiError | undefined =>
  statusOf(error) !== undefined &&
  isApiError((error as { data?: unknown }).data)
    ? (error as { data: ApiError }).data
    : undefined;

const isNetworkError = (error: QueryError): boolean =>
  statusOf(error) === 'FETCH_ERROR' || statusOf(error) === 'TIMEOUT_ERROR';

export const errorMessage = (error: QueryError): string => {
  if (isNetworkError(error)) return NETWORK_ERROR_MESSAGE;
  const apiError = toApiError(error);
  return (apiError && ERROR_MESSAGES[apiError.code]) ?? UNKNOWN_ERROR_MESSAGE;
};

const isValidationDetails = (
  details: unknown,
): details is ValidationErrorDetail[] =>
  Array.isArray(details) &&
  details.every(
    (detail) =>
      typeof (detail as ValidationErrorDetail).field === 'string' &&
      Array.isArray((detail as ValidationErrorDetail).errors),
  );

const formFieldOf = (path: string): string => path.split('.').at(-1) ?? path;

export const fieldErrors = (error: QueryError): Record<string, string> => {
  const apiError = toApiError(error);
  if (
    apiError?.code !== ERROR_CODE.VALIDATION_FAILED ||
    !isValidationDetails(apiError.details)
  ) {
    return {};
  }
  return Object.fromEntries(
    apiError.details.map(({ field }) => [
      formFieldOf(field),
      VALIDATION_MESSAGES.INVALID,
    ]),
  );
};
