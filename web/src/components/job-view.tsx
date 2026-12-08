"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, describeApiError, isApiError } from "@/lib/api";
import type { Job, Meal } from "@/lib/contract/schema";
import {
  CLIENT_WAIT_LIMIT_MS,
  isTerminalJobStatus,
  nextPollDelay,
  shouldGiveUpRetrying,
} from "@/lib/polling";
import {
  Button,
  ButtonLink,
  Card,
  Notice,
  PageTitle,
  Spinner,
} from "@/components/ui/primitives";
import { MealResult } from "@/components/meal-result";

type Retryable = "service" | "network" | "timeout" | "rate_limited";
const RETRYABLE: Retryable[] = [
  "service",
  "network",
  "timeout",
  "rate_limited",
];

/**
 * Polls GET /v1/jobs/{id}. Stops on terminal states, unmount, or a hidden page (resumes when
 * visible). Transient failures back off, and Retry-After is respected. Reaching the client wait
 * limit means status is UNCERTAIN: the server job is not cancelled and can still finish.
 */
export function JobView({ id }: { id: string }) {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [transientFailures, setTransientFailures] = useState(0);
  const [uncertain, setUncertain] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [correctedMeal, setCorrectedMeal] = useState<Meal | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const controller = new AbortController();
    const startedAt = Date.now();
    let failures = 0;
    let retryAfterMs: number | null = null;

    const schedule = (delay: number) => {
      if (cancelled) return;
      timer = setTimeout(() => void tick(), delay);
    };

    async function tick() {
      if (cancelled || document.hidden) return; // a visible page resumes via visibilitychange
      if (Date.now() - startedAt > CLIENT_WAIT_LIMIT_MS) {
        setUncertain(true);
        return;
      }
      try {
        const next = await api.getJob(id, controller.signal);
        if (cancelled) return;
        failures = 0;
        retryAfterMs = null;
        setTransientFailures(0);
        setError(null);
        setJob(next);
        if (isTerminalJobStatus(next.status)) return;
        schedule(nextPollDelay({ transientFailures: 0 }));
      } catch (err) {
        if (cancelled) return;
        if (isApiError(err) && err.kind === "aborted") return;
        if (isApiError(err) && RETRYABLE.includes(err.kind as Retryable)) {
          failures += 1;
          retryAfterMs = isApiError(err) ? err.retryAfterMs : null;
          setTransientFailures(failures);
          if (shouldGiveUpRetrying(failures)) {
            setUncertain(true);
            return;
          }
          schedule(
            nextPollDelay({ transientFailures: failures, retryAfterMs }),
          );
          return;
        }
        setError(err); // unauthorized, not found, contract: stop polling and explain
      }
    }

    const onVisible = () => {
      if (!document.hidden && !cancelled) {
        if (timer) clearTimeout(timer);
        void tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    void tick();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, attempt]);

  const terminal = job !== null && isTerminalJobStatus(job.status);
  const shownMeal =
    correctedMeal ?? (job?.status === "succeeded" ? job.meal : null);

  function checkAgain() {
    setUncertain(false);
    setError(null);
    setTransientFailures(0);
    setAttempt((n) => n + 1);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>{shownMeal ? "Your meal" : "Analyzing your meal"}</PageTitle>

      {error ? <ErrorState error={error} onRetry={checkAgain} /> : null}

      {!error && uncertain ? (
        <Notice tone="caution" title="We stopped waiting for a result">
          <p>
            The analysis may still finish. Checking again will not restart it.
            You can also look in your history later.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button onClick={checkAgain}>Check again</Button>
            <ButtonLink href="/history">Open history</ButtonLink>
          </div>
        </Notice>
      ) : null}

      {!error && !uncertain && !job ? (
        <Spinner label="Checking your photo" />
      ) : null}

      {!error && !uncertain && job && !terminal ? (
        <Card aria-labelledby="progress-heading">
          <h2 id="progress-heading" className="text-lg font-semibold">
            {job.status === "queued"
              ? "Waiting in the queue"
              : "Analyzing your photo"}
          </h2>
          <p className="mt-1 text-base text-muted">
            This can take a little while. You can leave this page; come back to
            the same link to see the result.
          </p>
          <div className="mt-3">
            <Spinner label={job.status === "queued" ? "Queued" : "Running"} />
          </div>
          {transientFailures > 0 ? (
            <p className="mt-3 text-sm text-muted" role="status">
              A status check failed, so we are retrying (attempt{" "}
              {transientFailures}). Your photo is safe.
            </p>
          ) : null}
        </Card>
      ) : null}

      {job?.status === "failed" && !error ? (
        <Notice tone="warning" title="Analysis failed">
          <p>{job.error?.message ?? "We could not analyze this photo."}</p>
          <p className="mt-2">
            Nothing was saved from this attempt. Try a clearer photo, or choose
            a different one.
          </p>
          <div className="mt-3">
            <ButtonLink href="/">Choose another photo</ButtonLink>
          </div>
        </Notice>
      ) : null}

      {shownMeal ? (
        <>
          {correctedMeal ? (
            <Notice tone="info" title="Correction saved">
              Totals, flags and history have been updated from the server’s
              response.
            </Notice>
          ) : null}
          <MealResult meal={shownMeal} onMealChange={setCorrectedMeal} />
        </>
      ) : null}

      {job?.status === "succeeded" && !job.meal ? (
        <Notice tone="warning" title="The result could not be shown">
          The analysis finished but returned no meal. Check your history or try
          again later.
        </Notice>
      ) : null}
    </div>
  );
}

function ErrorState({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  if (isApiError(error) && error.kind === "unauthorized") {
    return (
      <Notice tone="warning" title="Your session has expired">
        <p>Sign in again to see this analysis. Your photo was not changed.</p>
        <div className="mt-3">
          <ButtonLink href="/sign-in">Sign in</ButtonLink>
        </div>
      </Notice>
    );
  }
  if (isApiError(error) && error.kind === "not_found") {
    return (
      <Notice tone="warning" title="We could not find this analysis">
        <p>
          The link may be wrong, or the analysis may belong to another account.
        </p>
        <div className="mt-3">
          <ButtonLink href="/">Start a new analysis</ButtonLink>
        </div>
      </Notice>
    );
  }
  return (
    <Notice tone="warning" title="We could not check the analysis">
      <p>{describeApiError(error)}</p>
      <div className="mt-3">
        <Button onClick={onRetry}>Try again</Button>
      </div>
      <p className="mt-2 text-sm">
        <Link href="/history" className="underline">
          Open history
        </Link>
      </p>
    </Notice>
  );
}
