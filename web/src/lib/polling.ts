/**
 * Job polling policy. Pure functions so timing can be unit tested with fake clocks.
 *
 * - Active polling: about every 1.5 s while queued or running (brief: every 1 to 2 s).
 * - Transient errors: bounded exponential backoff, capped at 15 s, then "status uncertain".
 * - Retry-After from the server always wins when it is longer.
 * - A client wait limit means status is UNCERTAIN. It does not mean the server job was cancelled.
 */
export const BASE_POLL_MS = 1500;
export const MAX_BACKOFF_MS = 15_000;
export const MAX_TRANSIENT_FAILURES = 5;

/** Client wait limit. Overridable at build time so mock tests can exercise it quickly. */
export const CLIENT_WAIT_LIMIT_MS = Number(
  process.env.NEXT_PUBLIC_JOB_WAIT_LIMIT_MS ?? 180_000,
);

export interface PollState {
  transientFailures: number;
  retryAfterMs?: number | null;
}

export function nextPollDelay(state: PollState): number {
  let delay = BASE_POLL_MS;
  if (state.transientFailures > 0) {
    const exponential = BASE_POLL_MS * 2 ** (state.transientFailures - 1);
    delay = Math.min(MAX_BACKOFF_MS, exponential);
  }
  if (state.retryAfterMs && state.retryAfterMs > delay) {
    delay = state.retryAfterMs;
  }
  return delay;
}

export function shouldGiveUpRetrying(transientFailures: number): boolean {
  return transientFailures > MAX_TRANSIENT_FAILURES;
}

export function isTerminalJobStatus(status: string): boolean {
  return status === "succeeded" || status === "failed";
}
