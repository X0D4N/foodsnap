"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, describeApiError } from "@/lib/api";
import type { DailyTotals, Meal } from "@/lib/contract/schema";
import { createLatestGuard } from "@/lib/latest";
import { useHydrated } from "@/lib/hydration";
import { formatDateTime, formatMeasure, localDateString } from "@/lib/format";
import { Button, Card, Notice, Spinner } from "@/components/ui/primitives";
import { MealResult } from "@/components/meal-result";

function timezoneName(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Wrapper that renders only after hydration, so the local date and timezone are never server-guessed. */
export function HistoryView() {
  const hydrated = useHydrated();
  if (!hydrated) return <Spinner label="Loading history" />;
  return <HistoryContent />;
}

type LoadState = "loading" | "ready" | "error";

/**
 * Meal history plus daily totals. Totals come from GET /v1/meals/daily for the user's local date
 * and timezone. The browser never buckets meals by UTC on its own. Every state change happens in
 * an event handler or a promise callback, never synchronously inside an effect.
 */
function HistoryContent() {
  const [timezone] = useState(timezoneName);
  const [date, setDate] = useState(() => localDateString(new Date(), timezone));
  const [meals, setMeals] = useState<Meal[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [listState, setListState] = useState<LoadState>("loading");
  const [listError, setListError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [daily, setDaily] = useState<DailyTotals | null>(null);
  const [dailyState, setDailyState] = useState<LoadState>("loading");
  const [openId, setOpenId] = useState<string | null>(null);
  const listGuard = useRef(createLatestGuard());
  const dailyGuard = useRef(createLatestGuard());
  const moreLock = useRef(false);

  async function runList() {
    const token = listGuard.current.next();
    try {
      const page = await api.listMeals(null);
      if (!listGuard.current.isCurrent(token)) return;
      setMeals(page.items);
      setCursor(page.next_cursor);
      setListError(null);
      setListState("ready");
    } catch (err) {
      if (!listGuard.current.isCurrent(token)) return;
      setListError(describeApiError(err));
      setListState("error");
    }
  }

  async function runDaily(forDate: string) {
    const token = dailyGuard.current.next();
    try {
      const totals = await api.getDaily(forDate, timezone);
      if (!dailyGuard.current.isCurrent(token)) return;
      setDaily(totals);
      setDailyState("ready");
    } catch {
      if (!dailyGuard.current.isCurrent(token)) return;
      setDailyState("error");
    }
  }

  // Initial load on mount. The initial state values already say "loading".
  useEffect(() => {
    // Initial fetches. State is only set once each request settles, never synchronously here.
    // Later loads are triggered by the user's actions below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runList();
    void runDaily(date);
    const lists = listGuard.current;
    const dailies = dailyGuard.current;
    return () => {
      lists.invalidate();
      dailies.invalidate();
    };
    // Mount-only by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function retryList() {
    setListState("loading");
    setListError(null);
    void runList();
  }

  function changeDate(next: string) {
    setDate(next);
    setDailyState("loading");
    void runDaily(next);
  }

  async function loadMore() {
    if (!cursor || moreLock.current) return; // prevents duplicate page loads
    moreLock.current = true;
    setLoadingMore(true);
    const token = listGuard.current.next();
    try {
      const page = await api.listMeals(cursor);
      if (!listGuard.current.isCurrent(token)) return;
      setMeals((current) => [...current, ...page.items]);
      setCursor(page.next_cursor);
    } catch (err) {
      if (listGuard.current.isCurrent(token))
        setListError(describeApiError(err));
    } finally {
      moreLock.current = false;
      setLoadingMore(false);
    }
  }

  function onMealChanged(updated: Meal) {
    setMeals((current) =>
      current.map((meal) => (meal.id === updated.id ? updated : meal)),
    );
    // A correction changes totals, so the daily view is refreshed from the server.
    setDailyState("loading");
    void runDaily(date);
  }

  return (
    <div className="flex flex-col gap-6">
      <Card aria-labelledby="daily-heading">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="daily-heading" className="text-xl font-semibold">
              Daily totals
            </h2>
            <p className="mt-1 text-sm text-muted">
              Day boundaries use your local time zone ({timezone}).
            </p>
          </div>
          <label className="flex flex-col gap-1 text-base font-medium">
            Day
            <input
              type="date"
              value={date}
              onChange={(event) =>
                event.target.value && changeDate(event.target.value)
              }
              className="min-h-11 rounded-lg border border-line bg-surface px-3"
            />
          </label>
        </div>
        <div className="mt-4" aria-live="polite">
          {dailyState === "loading" ? <Spinner label="Loading totals" /> : null}
          {dailyState === "error" ? (
            <Notice tone="warning" title="Daily totals are unavailable">
              <p>Try again, or pick another day.</p>
              <div className="mt-3">
                <Button variant="secondary" onClick={() => changeDate(date)}>
                  Retry totals
                </Button>
              </div>
            </Notice>
          ) : null}
          {dailyState === "ready" && daily ? (
            <dl
              className="grid grid-cols-2 gap-4 sm:grid-cols-4"
              data-testid="daily-totals"
            >
              <div className="rounded-xl bg-paper p-3">
                <dt className="text-sm text-muted">Meals</dt>
                <dd
                  className="mt-1 text-2xl font-semibold"
                  data-testid="daily-count"
                >
                  {daily.meal_count}
                </dd>
              </div>
              <div className="rounded-xl bg-paper p-3">
                <dt className="text-sm text-muted">Energy</dt>
                <dd
                  className="mt-1 text-2xl font-semibold"
                  data-testid="daily-kcal"
                >
                  {
                    formatMeasure(
                      { value: daily.totals.kcal, interval: null },
                      "kcal",
                    ).primary
                  }
                </dd>
              </div>
              <div className="rounded-xl bg-paper p-3">
                <dt className="text-sm text-muted">Protein</dt>
                <dd className="mt-1 text-2xl font-semibold">
                  {
                    formatMeasure(
                      { value: daily.totals.protein_g, interval: null },
                      "g",
                    ).primary
                  }
                </dd>
              </div>
              <div className="rounded-xl bg-paper p-3">
                <dt className="text-sm text-muted">Carbs / fat</dt>
                <dd className="mt-1 text-2xl font-semibold">
                  {
                    formatMeasure(
                      { value: daily.totals.carbs_g, interval: null },
                      "g",
                    ).primary
                  }{" "}
                  /{" "}
                  {
                    formatMeasure(
                      { value: daily.totals.fat_g, interval: null },
                      "g",
                    ).primary
                  }
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      </Card>

      <section
        aria-labelledby="history-heading"
        className="flex flex-col gap-3"
      >
        <h2 id="history-heading" className="text-xl font-semibold">
          Recent meals
        </h2>

        {listState === "loading" ? (
          <Spinner label="Loading your meals" />
        ) : null}

        {listState === "error" ? (
          <Notice tone="warning" title="We could not load your history">
            <p>{listError}</p>
            <div className="mt-3">
              <Button onClick={retryList}>Try again</Button>
            </div>
          </Notice>
        ) : null}

        {listState === "ready" && meals.length === 0 ? (
          <Card>
            <p className="text-base">No meals saved yet.</p>
            <p className="mt-1 text-base text-muted">
              Analyzed meals appear here, with their daily totals.
            </p>
            <div className="mt-4">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-ink hover:bg-primary-hover"
              >
                Snap your first meal
              </Link>
            </div>
          </Card>
        ) : null}

        {meals.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {meals.map((meal) => {
              const open = openId === meal.id;
              const names =
                meal.items.map((item) => item.name).join(", ") || "No items";
              return (
                <li
                  key={meal.id}
                  className="rounded-2xl border border-line bg-surface shadow-sm"
                  data-testid="history-row"
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`meal-${meal.id}`}
                    onClick={() => setOpenId(open ? null : meal.id)}
                    className="flex min-h-11 w-full flex-col gap-1 px-4 py-3 text-left sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="flex flex-col">
                      <span className="font-semibold">
                        {formatDateTime(meal.created_at, timezone)}
                      </span>
                      <span className="text-base text-muted">{names}</span>
                    </span>
                    <span className="text-base font-medium">
                      {formatMeasure(meal.totals.kcal, "kcal").primary}
                      <span className="ml-2 text-primary-hover">
                        {open ? "Hide" : "Open"}
                      </span>
                    </span>
                  </button>
                  {open ? (
                    <div
                      id={`meal-${meal.id}`}
                      className="border-t border-line p-4"
                    >
                      <MealResult meal={meal} onMealChange={onMealChanged} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {listError && listState === "ready" ? (
          <Notice tone="warning" title="Could not load more meals">
            <p>{listError}</p>
          </Notice>
        ) : null}

        {cursor ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              aria-disabled={loadingMore}
            >
              {loadingMore ? "Loading…" : "Load more meals"}
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
