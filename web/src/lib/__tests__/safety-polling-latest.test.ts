import { describe, expect, it } from "vitest";
import type { Meal } from "@/lib/contract/schema";
import { safetyView } from "@/lib/safety";
import {
  isTerminalJobStatus,
  nextPollDelay,
  shouldGiveUpRetrying,
  BASE_POLL_MS,
  MAX_BACKOFF_MS,
} from "@/lib/polling";
import { createLatestGuard } from "@/lib/latest";
import { imageProblem, parseGrams, validateItemName } from "@/lib/validation";
import { parseRetryAfter } from "@/lib/api/http";

type Safety = Meal["safety"];
const match = {
  kind: "allergen" as const,
  key: "peanuts",
  item_id: "item-satay",
  ingredient: "peanut sauce",
  source: "hidden" as const,
};

describe("safetyView", () => {
  it("never produces a reassuring state from a failed check", () => {
    const view = safetyView({
      status: "failed",
      profile_applied: true,
      matches: [],
    });
    expect(view.tone).toBe("caution");
    expect(view.body).toMatch(/does not tell you whether the meal is safe/);
  });

  it("treats unknown status as caution, not as no match", () => {
    expect(
      safetyView({ status: "unknown", profile_applied: false, matches: [] })
        .tone,
    ).toBe("caution");
  });

  it("warns on a backend match and lists the evidence", () => {
    const view = safetyView({
      status: "checked",
      profile_applied: true,
      matches: [match],
    });
    expect(view.tone).toBe("warning");
    expect(view.matches).toHaveLength(1);
  });

  it("says no match was identified, with the disclaimer, when checked and clean", () => {
    const view = safetyView({
      status: "checked",
      profile_applied: true,
      matches: [],
    } satisfies Safety);
    expect(view.tone).toBe("neutral");
    expect(view.body).toMatch(/does not mean the meal is free of allergens/);
    expect(view.title).not.toMatch(/safe|allergy-free/i);
  });

  it("says when no profile was applied", () => {
    expect(
      safetyView({ status: "checked", profile_applied: false, matches: [] })
        .title,
    ).toBe("No profile applied");
  });
});

describe("polling policy", () => {
  it("polls at the base interval while healthy", () => {
    expect(nextPollDelay({ transientFailures: 0 })).toBe(BASE_POLL_MS);
  });

  it("backs off exponentially and caps the delay", () => {
    expect(nextPollDelay({ transientFailures: 1 })).toBe(1500);
    expect(nextPollDelay({ transientFailures: 2 })).toBe(3000);
    expect(nextPollDelay({ transientFailures: 10 })).toBe(MAX_BACKOFF_MS);
  });

  it("respects a longer Retry-After", () => {
    expect(nextPollDelay({ transientFailures: 1, retryAfterMs: 9000 })).toBe(
      9000,
    );
  });

  it("gives up after the bounded number of transient failures", () => {
    expect(shouldGiveUpRetrying(5)).toBe(false);
    expect(shouldGiveUpRetrying(6)).toBe(true);
  });

  it("recognises terminal job states only", () => {
    expect(isTerminalJobStatus("succeeded")).toBe(true);
    expect(isTerminalJobStatus("failed")).toBe(true);
    expect(isTerminalJobStatus("queued")).toBe(false);
    expect(isTerminalJobStatus("running")).toBe(false);
  });
});

describe("latest guard", () => {
  it("ignores a slow response that was superseded", () => {
    const guard = createLatestGuard();
    const slow = guard.next();
    const fast = guard.next();
    expect(guard.isCurrent(slow)).toBe(false);
    expect(guard.isCurrent(fast)).toBe(true);
  });

  it("invalidates in-flight work on demand", () => {
    const guard = createLatestGuard();
    const token = guard.next();
    guard.invalidate();
    expect(guard.isCurrent(token)).toBe(false);
  });
});

describe("validation", () => {
  it("rejects empty, unsupported and oversized images", () => {
    expect(imageProblem({ size: 0, type: "image/jpeg" })).toBe("empty");
    expect(imageProblem({ size: 10, type: "image/heic" })).toBe("unsupported");
    expect(imageProblem({ size: 11 * 1024 * 1024, type: "image/png" })).toBe(
      "too_large",
    );
    expect(imageProblem({ size: 1000, type: "image/webp" })).toBeNull();
  });

  it("validates grams and names", () => {
    expect(parseGrams("150.04")).toEqual({ ok: true, value: 150 });
    expect(parseGrams("0").ok).toBe(false);
    expect(parseGrams("abc").ok).toBe(false);
    expect(parseGrams("9999").ok).toBe(false);
    expect(validateItemName("   ")).toMatch(/Enter a name/);
    expect(validateItemName("Dal")).toBeNull();
  });
});

describe("Retry-After parsing", () => {
  it("accepts seconds and HTTP dates", () => {
    expect(parseRetryAfter("3")).toBe(3000);
    expect(
      parseRetryAfter(
        "Wed, 21 Oct 2015 07:28:00 GMT",
        Date.parse("Wed, 21 Oct 2015 07:27:00 GMT"),
      ),
    ).toBe(60000);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
  });
});
