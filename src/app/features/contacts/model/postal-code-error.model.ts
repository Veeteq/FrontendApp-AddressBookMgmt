import { HttpErrorResponse } from '@angular/common/http';

export type PostalCodeErrorCode =
  | 'POSTAL_CODE_QUOTA_EXCEEDED'
  | 'POSTAL_CODE_RATE_LIMITED'
  | 'POSTAL_CODE_PROVIDER_CONFLICT'
  | 'POSTAL_CODE_PROVIDER_ERROR'
  | 'POSTAL_CODE_CONNECTION_ERROR'
  | 'POSTAL_CODE_TIMEOUT';

export interface PostalCodeProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
}

export function getPostalCodeErrorMessage(code?: string): string {

  switch (code) {
    case 'POSTAL_CODE_QUOTA_EXCEEDED':
      return 'Postal code suggestions are temporarily unavailable due to provider limits.';

    case 'POSTAL_CODE_RATE_LIMITED':
      return 'Too many postal code requests. Please try again later.';

    case 'POSTAL_CODE_PROVIDER_CONFLICT':
      return 'The postal code provider could not process the request.';

    case 'POSTAL_CODE_PROVIDER_ERROR':
      return 'The postal code service is temporarily unavailable.';

    case 'POSTAL_CODE_CONNECTION_ERROR':
      return 'Unable to connect to the postal code service.';

    case 'POSTAL_CODE_TIMEOUT':
      return 'The postal code lookup timed out.';

    default:
      return 'Unable to retrieve postal code suggestions.';
  }
}

export function extractPostalCodeErrorCode(error: unknown): string | undefined {

  if (!error || typeof error !== 'object') return undefined;

  const normalized = error as {
    originalError?: unknown;
  };

  const httpError =
    normalized.originalError instanceof HttpErrorResponse
      ? normalized.originalError
      : error instanceof HttpErrorResponse
        ? error
        : null;

  if (!httpError) return undefined;

  const problem = httpError.error;

  if (!problem || typeof problem !== 'object') return undefined;

  const code = (problem as PostalCodeProblemDetail).code;

  return typeof code === 'string' ? code : undefined;
}