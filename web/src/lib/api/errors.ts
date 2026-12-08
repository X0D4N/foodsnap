export type ApiErrorKind =
  | "unauthorized" // 401: session missing or expired
  | "forbidden" // 403
  | "not_found" // 404
  | "validation" // 400, 413, 415, 422: the input was rejected
  | "rate_limited" // 429
  | "service" // 5xx or a dependency failure
  | "network" // no response (offline, DNS, CORS)
  | "timeout" // client-side wait limit reached
  | "aborted" // caller cancelled the request (not an error to show)
  | "contract"; // response did not match the provisional schema

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly retryAfterMs: number | null;

  constructor(
    kind: ApiErrorKind,
    message: string,
    options: { status?: number | null; retryAfterMs?: number | null } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = options.status ?? null;
    this.retryAfterMs = options.retryAfterMs ?? null;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

/** Human-readable text for each failure kind. Never includes response bodies or tokens. */
export function describeApiError(err: unknown): string {
  if (!isApiError(err)) return "Something went wrong. Please try again.";
  switch (err.kind) {
    case "unauthorized":
      return "Your session has expired. Sign in again to continue.";
    case "forbidden":
      return "You do not have permission to do that.";
    case "not_found":
      return "We could not find that item. It may have been deleted.";
    case "validation":
      return (
        err.message ||
        "The request was rejected. Check the input and try again."
      );
    case "rate_limited":
      return err.retryAfterMs
        ? `Too many requests. Try again in ${Math.ceil(err.retryAfterMs / 1000)} seconds.`
        : "Too many requests. Try again in a little while.";
    case "service":
      return "The service had a problem. Your data has not been lost; please try again.";
    case "network":
      return "No connection to the FoodSnap service. Check your connection and try again.";
    case "timeout":
      return "The service took too long to respond.";
    case "aborted":
      return "The request was cancelled.";
    case "contract":
      return "The service sent a response this version of the app cannot read. Please reload.";
  }
}
