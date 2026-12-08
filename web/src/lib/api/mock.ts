/**
 * Deterministic mock backend for frontend work and Playwright. Used only when
 * NEXT_PUBLIC_API_MODE=mock. Every response is synthetic; the UI labels it as demo data.
 *
 * Scenario is chosen in the demo banner and stored per tab (sessionStorage). A job id embeds the
 * scenario it was created with, so /jobs/<id> can be opened directly.
 */
import { ApiError } from "./errors";
import type { FoodSnapApi } from "./types";
import {
  ALLERGEN_GROUPS,
  type AllergenGroup,
  type Deletion,
  type FoodCandidate,
  type History,
  type Job,
  type Meal,
  type MealItem,
  type Profile,
  type ProfileInput,
  type DailyTotals,
} from "@/lib/contract/schema";
import {
  buildMeal,
  historySeeds,
  isScenario,
  sumNutrition,
  type Scenario,
} from "@/lib/fixtures/meals";
import { MOCK_SCENARIO_STORAGE_KEY } from "@/lib/mock-scenario";

const MOCK_DELAY_MS = 250;
const PAGE_SIZE = 10;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function currentScenario(): Scenario {
  try {
    const stored = window.sessionStorage.getItem(MOCK_SCENARIO_STORAGE_KEY);
    if (stored && isScenario(stored)) return stored;
  } catch {
    // Storage can be blocked; fall back to the default scenario.
  }
  return "mixed";
}

function failIfExpired(scenario: Scenario): void {
  if (scenario === "expired")
    throw new ApiError("unauthorized", "Session expired", { status: 401 });
}

interface JobRecord {
  scenario: Scenario;
  polls: number;
  meal: Meal | null;
}

const jobs = new Map<string, JobRecord>();
const meals = new Map<string, Meal>();
let profile: Profile | null = null;
let counter = 0;

function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}_${counter}`;
}

// Seeds: two synthetic earlier meals for the history and daily-total views.
for (const seed of historySeeds()) {
  const id = nextId("meal");
  meals.set(id, buildMeal(id, seed.scenario, seed.createdAt));
}

const ALLERGEN_RULES: [RegExp, AllergenGroup][] = [
  [/peanut/i, "peanuts"],
  [/\b(milk|paneer|ghee|cheese|cream|yogh?urt|butter)\b/i, "dairy"],
  [/\beggs?\b/i, "egg"],
  [/\b(wheat|naan|roti|bread|flour|gluten)\b/i, "gluten"],
  [/\b(soy|tofu|edamame)\b/i, "soy"],
  [/\b(fish|anchov)/i, "fish"],
  [/\b(prawn|shrimp|crab)/i, "shellfish"],
  [/\b(sesame|tahini)\b/i, "sesame"],
  [/\b(almond|cashew|walnut|pistachio)/i, "tree_nuts"],
];

const DIET_RULES: {
  diet: "vegan" | "vegetarian" | "halal";
  pattern: RegExp;
}[] = [
  {
    diet: "vegan",
    pattern:
      /(chicken|beef|pork|lamb|mutton|fish|prawn|shrimp|milk|paneer|ghee|cheese|cream|eggs?|butter|yogh?urt)/i,
  },
  {
    diet: "vegetarian",
    pattern: /(chicken|beef|pork|lamb|mutton|fish|prawn|shrimp|anchov)/i,
  },
  { diet: "halal", pattern: /(pork|bacon|lard)/i },
];

/** Mock-only rule table. The real engine is Member Four's deterministic backend module. */
function applySafety(meal: Meal, current: Profile | null): Meal {
  if (meal.safety.status !== "checked") {
    return {
      ...meal,
      safety: {
        status: meal.safety.status,
        profile_applied: false,
        matches: [],
      },
    };
  }
  if (!current) {
    return {
      ...meal,
      safety: { status: "checked", profile_applied: false, matches: [] },
    };
  }
  const matches: Meal["safety"]["matches"] = [];
  for (const item of meal.items) {
    const sources: { ingredient: string; source: "visible" | "hidden" }[] = [
      ...item.visible_ingredients.map((ingredient) => ({
        ingredient,
        source: "visible" as const,
      })),
      ...item.hidden_ingredients.map((h) => ({
        ingredient: h.name,
        source: "hidden" as const,
      })),
    ];
    for (const { ingredient, source } of sources) {
      for (const [pattern, group] of ALLERGEN_RULES) {
        if (pattern.test(ingredient) && current.allergies.includes(group)) {
          matches.push({
            kind: "allergen",
            key: group,
            item_id: item.id,
            ingredient,
            source,
          });
        }
      }
      for (const rule of DIET_RULES) {
        if (
          current.diets.includes(rule.diet) &&
          rule.pattern.test(ingredient)
        ) {
          matches.push({
            kind: "diet",
            key: rule.diet,
            item_id: item.id,
            ingredient,
            source,
          });
        }
      }
    }
  }
  return {
    ...meal,
    safety: { status: "checked", profile_applied: true, matches },
  };
}

function scaleMeasure(
  measure: MealItem["grams"],
  ratio: number,
): MealItem["grams"] {
  const scale = (v: number) => Math.round(v * ratio * 10) / 10;
  return {
    value: measure.value === null ? null : scale(measure.value),
    interval:
      measure.interval === null
        ? null
        : measure.interval.kind === "bounds"
          ? {
              kind: "bounds",
              low: scale(measure.interval.low),
              high: scale(measure.interval.high),
            }
          : measure.interval,
  };
}

function recalc(meal: Meal): Meal {
  const items = meal.items;
  return { ...meal, totals: sumNutrition(items) };
}

const FOOD_CATALOG: FoodCandidate[] = [
  {
    id: "food-rice-basmati",
    name: "Basmati rice, cooked",
    dataset: "USDA_FNDDS",
    descriptor: "cooked",
    kcal_per_100g: 130,
    score: 0.95,
  },
  {
    id: "food-rice-brown",
    name: "Brown rice, cooked",
    dataset: "USDA_FNDDS",
    descriptor: "cooked",
    kcal_per_100g: 123,
    score: 0.7,
  },
  {
    id: "food-aubergine-raw",
    name: "Aubergine (brinjal), raw",
    dataset: "USDA_FOUNDATION",
    descriptor: "raw",
    kcal_per_100g: 25,
    score: 0.88,
  },
  {
    id: "food-aubergine-curry",
    name: "Aubergine curry, cooked",
    dataset: "USDA_FNDDS",
    descriptor: "cooked",
    kcal_per_100g: 96,
    score: 0.79,
  },
  {
    id: "food-chicken-grilled",
    name: "Chicken breast, grilled",
    dataset: "USDA_FNDDS",
    descriptor: "cooked",
    kcal_per_100g: 165,
    score: 0.92,
  },
  {
    id: "food-paneer-raw",
    name: "Paneer, raw",
    dataset: "USDA_FOUNDATION",
    descriptor: "raw",
    kcal_per_100g: 321,
    score: 0.9,
  },
  {
    id: "food-dal-yellow",
    name: "Dal, yellow, cooked",
    dataset: "USDA_FOUNDATION",
    descriptor: "cooked",
    kcal_per_100g: 116,
    score: 0.81,
  },
  {
    id: "food-peanut-butter",
    name: "Peanut butter",
    dataset: "USDA_FNDDS",
    descriptor: null,
    kcal_per_100g: 588,
    score: 0.6,
  },
];

function delayed<T>(value: () => T): Promise<T> {
  return sleep(MOCK_DELAY_MS).then(value);
}

function localDate(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function allMeals(scenario: Scenario): Meal[] {
  const stored = [...meals.values()];
  if (scenario === "paged") {
    for (let i = 0; i < 25; i += 1) {
      const day = String(1 + (i % 9)).padStart(2, "0");
      const createdAt = `2026-11-${day}T1${i % 9}:00:00.000Z`;
      stored.push(buildMeal(`paged_${i}`, "mixed", createdAt));
    }
  }
  return stored.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

const mockImpl: FoodSnapApi = {
  analyze(image) {
    const scenario = currentScenario();
    failIfExpired(scenario);
    if (scenario === "unauthorized")
      throw new ApiError("unauthorized", "Not signed in", { status: 401 });
    if (scenario === "ratelimit") {
      return Promise.reject(
        new ApiError("rate_limited", "Too many requests", {
          status: 429,
          retryAfterMs: 2000,
        }),
      );
    }
    if (scenario === "invalid" || image.size === 0) {
      return Promise.reject(
        new ApiError("validation", "Demo service rejected this image", {
          status: 415,
        }),
      );
    }
    const id = `job_${scenario}_${counter + 1}`;
    counter += 1;
    jobs.set(id, { scenario, polls: 0, meal: null });
    return delayed(() => id);
  },

  getJob(jobId) {
    const match = /^job_([a-z]+)_\d+$/.exec(jobId);
    const record = match && isScenario(match[1]) ? jobs.get(jobId) : undefined;
    if (!record)
      return Promise.reject(
        new ApiError("not_found", "Job not found", { status: 404 }),
      );
    failIfExpired(record.scenario);
    record.polls += 1;
    return sleep(MOCK_DELAY_MS).then((): Job => {
      if (record.scenario === "transient" && record.polls === 2) {
        throw new ApiError("service", "Status check failed", { status: 503 });
      }
      if (record.scenario === "queuedslow") {
        return { id: jobId, status: "queued", meal: null, error: null };
      }
      const threshold = record.scenario === "transient" ? 4 : 3;
      if (record.polls === 1)
        return { id: jobId, status: "queued", meal: null, error: null };
      if (record.polls < threshold)
        return { id: jobId, status: "running", meal: null, error: null };
      if (record.scenario === "failed") {
        return {
          id: jobId,
          status: "failed",
          meal: null,
          error: {
            code: "analysis_failed",
            message: "We could not read a meal from this photo.",
            retryable: true,
          },
        };
      }
      if (!record.meal) {
        const mealId = nextId("meal");
        const built = buildMeal(
          mealId,
          record.scenario,
          new Date().toISOString(),
        );
        record.meal = applySafety(built, profile);
        meals.set(mealId, record.meal);
      }
      return { id: jobId, status: "succeeded", meal: record.meal, error: null };
    });
  },

  correctItem(mealId, itemId, input) {
    const scenario = currentScenario();
    failIfExpired(scenario);
    return sleep(MOCK_DELAY_MS).then(() => {
      if (scenario === "savefail")
        throw new ApiError("service", "Save failed", { status: 500 });
      const meal = meals.get(mealId);
      if (!meal)
        throw new ApiError("not_found", "Meal not found", { status: 404 });
      const index = meal.items.findIndex((i) => i.id === itemId);
      if (index < 0)
        throw new ApiError("not_found", "Item not found", { status: 404 });
      if (
        input.grams !== undefined &&
        (!Number.isFinite(input.grams) || input.grams <= 0)
      ) {
        throw new ApiError("validation", "Grams must be greater than zero", {
          status: 400,
        });
      }
      const original = meal.items[index];
      const ratio =
        input.grams !== undefined && original.grams.value
          ? input.grams / original.grams.value
          : 1;
      const updated: MealItem = {
        ...original,
        name: input.name?.trim() ? input.name.trim() : original.name,
        grams:
          input.grams !== undefined
            ? { ...scaleMeasure(original.grams, ratio), value: input.grams }
            : original.grams,
        nutrition: {
          kcal: scaleMeasure(original.nutrition.kcal, ratio),
          protein_g: scaleMeasure(original.nutrition.protein_g, ratio),
          carbs_g: scaleMeasure(original.nutrition.carbs_g, ratio),
          fat_g: scaleMeasure(original.nutrition.fat_g, ratio),
        },
        user_corrected: true,
      };
      const items = meal.items.map((i, idx) => (idx === index ? updated : i));
      const next = applySafety(recalc({ ...meal, items }), profile);
      meals.set(mealId, next);
      return next;
    });
  },

  searchFoods(query) {
    const scenario = currentScenario();
    failIfExpired(scenario);
    if (scenario === "searchfail") {
      return Promise.reject(
        new ApiError("service", "Search failed", { status: 500 }),
      );
    }
    // Queries starting with "slow" return late, so tests can prove stale responses are ignored.
    const wait = query.toLowerCase().startsWith("slow") ? 1500 : MOCK_DELAY_MS;
    const needle = query.trim().toLowerCase();
    return sleep(wait).then(() =>
      needle
        ? FOOD_CATALOG.filter((f) => f.name.toLowerCase().includes(needle))
        : [],
    );
  },

  getProfile() {
    const scenario = currentScenario();
    failIfExpired(scenario);
    return delayed(
      () =>
        profile ?? {
          allergies: [],
          diets: [],
          training_consent: false,
          updated_at: null,
        },
    );
  },

  saveProfile(input: ProfileInput) {
    const scenario = currentScenario();
    failIfExpired(scenario);
    return sleep(MOCK_DELAY_MS).then(() => {
      if (scenario === "profilefail")
        throw new ApiError("service", "Could not save profile", {
          status: 500,
        });
      const unique = ALLERGEN_GROUPS.filter((g) => input.allergies.includes(g));
      profile = {
        allergies: unique,
        diets: input.diets,
        training_consent: input.training_consent,
        updated_at: new Date().toISOString(),
      };
      return profile;
    });
  },

  listMeals(cursor) {
    const scenario = currentScenario();
    failIfExpired(scenario);
    return delayed((): History => {
      if (scenario === "empty") return { items: [], next_cursor: null };
      const all = allMeals(scenario);
      const offset = cursor ? Number(cursor) : 0;
      const page = all.slice(offset, offset + PAGE_SIZE);
      const next =
        offset + PAGE_SIZE < all.length ? String(offset + PAGE_SIZE) : null;
      return { items: page, next_cursor: next };
    });
  },

  getDaily(date, timezone) {
    const scenario = currentScenario();
    failIfExpired(scenario);
    return delayed((): DailyTotals => {
      const todays = allMeals(scenario).filter(
        (m) => localDate(m.created_at, timezone) === date,
      );
      const sum = (pick: (m: Meal) => number | null) =>
        Math.round(todays.reduce((acc, m) => acc + (pick(m) ?? 0), 0) * 10) /
        10;
      return {
        date,
        timezone,
        meal_count: todays.length,
        totals: {
          kcal: sum((m) => m.totals.kcal.value),
          protein_g: sum((m) => m.totals.protein_g.value),
          carbs_g: sum((m) => m.totals.carbs_g.value),
          fat_g: sum((m) => m.totals.fat_g.value),
        },
      };
    });
  },

  deleteMyData() {
    const scenario = currentScenario();
    failIfExpired(scenario);
    return sleep(MOCK_DELAY_MS).then((): Deletion => {
      if (scenario === "deletefail")
        throw new ApiError("service", "Deletion failed", { status: 500 });
      if (scenario === "deletepending") return { status: "accepted" };
      meals.clear();
      jobs.clear();
      profile = null;
      return { status: "completed" };
    });
  },
};

/** Convert synchronous throws into rejected promises so callers handle every failure the same way. */
type AnyAsync = (...args: never[]) => Promise<unknown>;
function asyncSafe(api: FoodSnapApi): FoodSnapApi {
  const wrapped = Object.entries(api).map(([name, fn]) => {
    const impl = fn as AnyAsync;
    const safe = (...args: never[]): Promise<unknown> => {
      try {
        return impl(...args);
      } catch (err) {
        return Promise.reject(err);
      }
    };
    return [name, safe];
  });
  return Object.fromEntries(wrapped) as unknown as FoodSnapApi;
}

export const mockApi: FoodSnapApi = asyncSafe(mockImpl);
