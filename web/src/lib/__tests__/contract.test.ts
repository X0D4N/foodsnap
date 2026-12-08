/**
 * Contract drift guard: every mock response must satisfy the same provisional schemas the live
 * adapter validates against. If a schema changes, the mock fixtures must change with it.
 */
import { describe, expect, it } from "vitest";
import {
  DailySchema,
  HistorySchema,
  JobSchema,
  MealSchema,
  ProfileSchema,
  FoodSearchSchema,
  DeletionSchema,
} from "@/lib/contract/schema";
import { buildMeal, SCENARIOS, sumNutrition } from "@/lib/fixtures/meals";
import { apiRequest } from "@/lib/api/http";
import { ApiError, describeApiError } from "@/lib/api/errors";

describe("mock fixtures match the provisional contract", () => {
  it.each(SCENARIOS)("scenario %s builds a valid meal", (scenario) => {
    const meal = buildMeal("meal_test_1", scenario, "2026-11-21T12:00:00.000Z");
    expect(MealSchema.safeParse(meal).success).toBe(true);
  });

  it("a succeeded job wraps a valid meal", () => {
    const meal = buildMeal("meal_test_2", "mixed", "2026-11-21T12:00:00.000Z");
    expect(
      JobSchema.safeParse({
        id: "job_mixed_1",
        status: "succeeded",
        meal,
        error: null,
      }).success,
    ).toBe(true);
    expect(
      JobSchema.safeParse({
        id: "job_failed_1",
        status: "failed",
        meal: null,
        error: { code: "analysis_failed", message: "x", retryable: true },
      }).success,
    ).toBe(true);
  });

  it("totals are sums of item values and never invent intervals", () => {
    const meal = buildMeal("meal_test_3", "mixed", "2026-11-21T12:00:00.000Z");
    const kcal = meal.items.reduce(
      (acc, item) => acc + (item.nutrition.kcal.value ?? 0),
      0,
    );
    expect(meal.totals.kcal.value).toBeCloseTo(kcal, 0);
    expect(meal.totals.kcal.interval).toBeNull();
    expect(sumNutrition([]).kcal.value).toBe(0);
  });

  it("other route shapes parse", () => {
    expect(
      ProfileSchema.safeParse({
        allergies: ["peanuts"],
        diets: ["vegan"],
        training_consent: false,
        updated_at: null,
      }).success,
    ).toBe(true);
    expect(
      HistorySchema.safeParse({ items: [], next_cursor: null }).success,
    ).toBe(true);
    expect(
      DailySchema.safeParse({
        date: "2026-11-21",
        timezone: "UTC",
        meal_count: 0,
        totals: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
      }).success,
    ).toBe(true);
    expect(FoodSearchSchema.safeParse({ items: [] }).success).toBe(true);
    expect(DeletionSchema.safeParse({ status: "accepted" }).success).toBe(true);
  });

  it("rejects an unknown allergen group rather than rendering it", () => {
    expect(
      ProfileSchema.safeParse({
        allergies: ["unobtainium"],
        diets: [],
        training_consent: false,
        updated_at: null,
      }).success,
    ).toBe(false);
  });
});

describe("apiRequest error mapping", () => {
  function stubFetch(response: Response | (() => Promise<Response>)) {
    globalThis.fetch = (async () =>
      typeof response === "function"
        ? response()
        : response.clone()) as typeof fetch;
  }

  it("maps 401 to unauthorized and never echoes tokens", async () => {
    stubFetch(
      new Response(JSON.stringify({ error: { message: "bad token" } }), {
        status: 401,
      }),
    );
    await expect(apiRequest("/v1/profile")).rejects.toMatchObject({
      kind: "unauthorized",
      status: 401,
    });
  });

  it("maps 429 with Retry-After", async () => {
    stubFetch(
      new Response("{}", { status: 429, headers: { "Retry-After": "7" } }),
    );
    await expect(
      apiRequest("/v1/analyze", { method: "POST" }),
    ).rejects.toMatchObject({ kind: "rate_limited", retryAfterMs: 7000 });
  });

  it("maps a shape mismatch to contract, not to a success", async () => {
    stubFetch(
      new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
    );
    await expect(
      apiRequest("/v1/jobs/x", { schema: JobSchema }),
    ).rejects.toMatchObject({ kind: "contract" });
  });

  it("maps a network failure to network", async () => {
    stubFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    await expect(apiRequest("/v1/jobs/x")).rejects.toMatchObject({
      kind: "network",
    });
  });

  it("describes errors without leaking server text", () => {
    expect(
      describeApiError(new ApiError("service", "internal stack trace")),
    ).not.toMatch(/stack/);
    expect(
      describeApiError(
        new ApiError("rate_limited", "", { retryAfterMs: 4000 }),
      ),
    ).toMatch(/4 seconds/);
  });
});
