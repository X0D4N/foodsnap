import type { Interval, Measure } from "@/lib/contract/schema";

export const UNAVAILABLE = "Not available";

/** Rounding rules: whole kcal, whole grams at 10 g and above, one decimal below that. */
export function roundValue(value: number, unit: "kcal" | "g"): string {
  if (unit === "kcal") return String(Math.round(value));
  if (Math.abs(value) >= 10) return String(Math.round(value));
  return String(Math.round(value * 10) / 10);
}

function intervalText(
  interval: Interval,
  value: number | null,
  unit: "kcal" | "g",
): string | null {
  if (interval.kind === "bounds") {
    return `range ${roundValue(interval.low, unit)}–${roundValue(interval.high, unit)} ${unit}`;
  }
  if (value === null) return null;
  return `± ${roundValue(interval.margin, unit)} ${unit}`;
}

export interface MeasureView {
  /** Main figure, e.g. "520 kcal", or "Not available". Zero is shown as "0 kcal". */
  primary: string;
  /** Uncertainty text, or null when the backend supplied no interval. Never invented. */
  range: string | null;
  available: boolean;
}

/**
 * Formats one backend measure. null value = "Not available" (missing data, not zero).
 * Symmetric margins print as "±"; bounds print as a range; no interval prints nothing extra.
 */
export function formatMeasure(
  measure: Measure | null | undefined,
  unit: "kcal" | "g",
): MeasureView {
  if (!measure || measure.value === null) {
    return { primary: UNAVAILABLE, range: null, available: false };
  }
  const primary = `${roundValue(measure.value, unit)} ${unit}`;
  const range = measure.interval
    ? intervalText(measure.interval, measure.value, unit)
    : null;
  return { primary, range, available: true };
}

/** Macros are grams; kcal is kilocalories. Labels stay explicit for screen readers. */
export function measureLabel(unit: "kcal" | "g"): string {
  return unit === "kcal" ? "kilocalories" : "grams";
}

/** Local date for a Date in the user's timezone, as YYYY-MM-DD (matches the daily endpoint). */
export function localDateString(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatDateTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}
