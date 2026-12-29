/** An error whose message may be shown to the person using the app. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, message: string, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** What the database reports, in words. Anything not listed is an internal error. */
const FROM_DATABASE: Record<string, [number, string, string]> = {
  23503: [409, 'This change refers to a record that no longer exists, or that is still in use.', 'conflict'],
  23505: [409, 'A record with this ID or email address already exists.', 'conflict'],
  23502: [400, 'A record is missing a required value.', ''],
  '22P02': [400, 'A record holds a value that cannot be stored.', ''],
  '22P05': [400, 'A record holds a character that cannot be stored.', ''],
};

export function toHttpError(e: unknown): HttpError | null {
  if (e instanceof HttpError) return e;
  if (!(e instanceof Error)) return null;
  const { code, status, expose } = e as Error & { code?: string; status?: number; expose?: boolean };
  const known = code ? FROM_DATABASE[code] : undefined;
  if (known) return new HttpError(...known);
  // Raised by Express itself, such as a request that is too large.
  return status && status < 500 && expose ? new HttpError(status, e.message) : null;
}
