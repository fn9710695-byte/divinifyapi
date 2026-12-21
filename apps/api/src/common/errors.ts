/**
 * Domain errors carry an HTTP status so services stay free of Nest imports
 * where possible, and the filter turns them into clean JSON responses.
 */
export class DomainError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new DomainError(`${what} not found`, 404, 'NOT_FOUND');
export const forbidden = (why = 'Not allowed') => new DomainError(why, 403, 'FORBIDDEN');
export const conflict = (why: string) => new DomainError(why, 409, 'CONFLICT');
export const badRequest = (why: string) => new DomainError(why, 400, 'BAD_REQUEST');
export const unauthorized = (why = 'Not signed in') => new DomainError(why, 401, 'UNAUTHORIZED');
export const tooMany = (why: string) => new DomainError(why, 429, 'TOO_MANY_REQUESTS');
export const unavailable = (why: string) => new DomainError(why, 503, 'UNAVAILABLE');

/** Postgres error codes we translate into domain errors. */
export const PG = {
  UNIQUE_VIOLATION: '23505',
  EXCLUSION_VIOLATION: '23P01',
  CHECK_VIOLATION: '23514',
} as const;

export function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
}
