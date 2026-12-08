/**
 * Synthetic demo meals for mock mode. These are NOT real analyses and contain no personal data.
 * Each scenario exercises one UI state the brief requires (see docs/member-one/test-matrix.md).
 */
import type {
  Confidence,
  Interval,
  Measure,
  Meal,
  MealItem,
  Nutrition,
} from "@/lib/contract/schema";
import {
  ellipsePolygon,
  illustrationDataUrl,
  ILLUSTRATION_HEIGHT,
  ILLUSTRATION_WIDTH,
  type ShapeName,
} from "./illustration";

export const SCENARIOS = [
  "mixed",
  "lowconf",
  "allergy",
  "unknown",
  "safetyfail",
  "nomask",
  "nointervals",
  "degraded",
  "noimage",
  "failed",
  "transient",
  "queuedslow",
  "unauthorized",
  "expired",
  "ratelimit",
  "invalid",
  "savefail",
  "searchfail",
  "profilefail",
  "deletefail",
  "deletepending",
  "empty",
  "paged",
] as const;

export type Scenario = (typeof SCENARIOS)[number];

export function isScenario(value: string): value is Scenario {
  return (SCENARIOS as readonly string[]).includes(value);
}

const plain = (value: number | null): Measure => ({ value, interval: null });
const bounds = (value: number, low: number, high: number): Measure => ({
  value,
  interval: { kind: "bounds", low, high } satisfies Interval,
});
const symmetric = (value: number, margin: number): Measure => ({
  value,
  interval: { kind: "symmetric", margin } satisfies Interval,
});

interface ItemSeed {
  id: string;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  shape: ShapeName | null;
  visible: string[];
  hidden: { name: string; confidence: Confidence }[];
  classification: Confidence | null;
  match: MealItem["match"];
}

const CONFIDENT = (name: string, score = 0.93): MealItem["match"] => ({
  status: "confident",
  score,
  source: {
    id: `food-${name.replace(/\W+/g, "-").toLowerCase()}`,
    name,
    dataset: "USDA_FNDDS",
    descriptor: "cooked",
  },
});

const CHICKEN: ItemSeed = {
  id: "item-chicken",
  name: "Grilled chicken breast",
  grams: 150,
  kcal: 248,
  protein: 46,
  carbs: 0,
  fat: 5,
  shape: "chicken",
  visible: ["chicken breast", "black pepper"],
  hidden: [{ name: "olive oil", confidence: "medium" }],
  classification: "high",
  match: CONFIDENT("Chicken breast, grilled"),
};

const RICE: ItemSeed = {
  id: "item-rice",
  name: "Basmati rice",
  grams: 180,
  kcal: 234,
  protein: 4.8,
  carbs: 51,
  fat: 0.5,
  shape: "rice",
  visible: ["basmati rice"],
  hidden: [{ name: "ghee", confidence: "low" }],
  classification: "high",
  match: CONFIDENT("Rice, white, cooked"),
};

const DAL: ItemSeed = {
  id: "item-dal",
  name: "Yellow dal",
  grams: 130,
  kcal: 150,
  protein: 9,
  carbs: 22,
  fat: 3.5,
  shape: "dal",
  visible: ["yellow lentils", "onion", "tomato"],
  hidden: [{ name: "cumin oil", confidence: "low" }],
  classification: "medium",
  match: {
    status: "confident",
    score: 0.81,
    source: {
      id: "food-dal-yellow",
      name: "Dal, yellow, cooked",
      dataset: "USDA_FOUNDATION",
      descriptor: "cooked",
    },
  },
};

const SATAY: ItemSeed = {
  id: "item-satay",
  name: "Chicken satay",
  grams: 120,
  kcal: 265,
  protein: 22,
  carbs: 9,
  fat: 16,
  shape: "satay",
  visible: ["chicken", "skewer"],
  hidden: [{ name: "peanut sauce", confidence: "medium" }],
  classification: "high",
  match: CONFIDENT("Chicken satay with peanut sauce"),
};

interface ScenarioSeed {
  items: ItemSeed[];
  masks: boolean;
  intervals: boolean;
  image: boolean;
  safety: "checked" | "unknown" | "failed";
  stages: Meal["stages"];
}

const OK_STAGES: Meal["stages"] = [
  { name: "identify", status: "ok" },
  { name: "segment", status: "ok" },
  { name: "portion", status: "ok" },
  { name: "match", status: "ok" },
  { name: "allergen", status: "ok" },
];

export function seedFor(scenario: string): ScenarioSeed {
  const base: ScenarioSeed = {
    items: [CHICKEN, RICE, DAL],
    masks: true,
    intervals: true,
    image: true,
    safety: "checked",
    stages: OK_STAGES,
  };
  switch (scenario) {
    case "lowconf":
      return {
        ...base,
        items: [
          CHICKEN,
          RICE,
          {
            ...DAL,
            classification: "low",
            match: {
              status: "needs_confirmation",
              score: 0.41,
              source: {
                id: "food-dal-generic",
                name: "Lentil soup",
                dataset: "USDA_FNDDS",
                descriptor: "cooked",
              },
            },
          },
        ],
      };
    case "allergy":
      return { ...base, items: [SATAY, RICE] };
    case "unknown":
      return { ...base, safety: "unknown" };
    case "safetyfail":
      return { ...base, safety: "failed" };
    case "nomask":
      return {
        ...base,
        masks: false,
        stages: [
          { name: "identify", status: "ok" },
          { name: "segment", status: "skipped" },
          { name: "portion", status: "ok" },
          { name: "match", status: "ok" },
          { name: "allergen", status: "ok" },
        ],
      };
    case "nointervals":
      return { ...base, intervals: false };
    case "degraded":
      return {
        ...base,
        masks: false,
        stages: [
          { name: "identify", status: "ok" },
          { name: "segment", status: "fallback" },
          { name: "portion", status: "skipped" },
          { name: "match", status: "ok" },
          { name: "allergen", status: "ok" },
        ],
      };
    case "noimage":
      return { ...base, image: false, masks: false };
    default:
      return base;
  }
}

function toItem(seed: ItemSeed, intervals: boolean, masks: boolean): MealItem {
  const nutrition: Nutrition = intervals
    ? {
        kcal: bounds(
          seed.kcal,
          Math.round(seed.kcal * 0.85),
          Math.round(seed.kcal * 1.15),
        ),
        protein_g: symmetric(
          seed.protein,
          Math.round(seed.protein * 0.15 * 10) / 10,
        ),
        carbs_g: symmetric(seed.carbs, Math.round(seed.carbs * 0.15 * 10) / 10),
        fat_g: symmetric(seed.fat, Math.round(seed.fat * 0.15 * 10) / 10),
      }
    : {
        kcal: plain(seed.kcal),
        protein_g: plain(seed.protein),
        carbs_g: plain(seed.carbs),
        fat_g: plain(seed.fat),
      };
  return {
    id: seed.id,
    name: seed.name,
    grams: intervals ? symmetric(seed.grams, 15) : plain(seed.grams),
    nutrition,
    classification_confidence: seed.classification,
    match: seed.match,
    visible_ingredients: seed.visible,
    hidden_ingredients: seed.hidden,
    mask: masks && seed.shape ? { points: ellipsePolygon(seed.shape) } : null,
    user_corrected: false,
  };
}

/** Totals are sums of item values. Intervals are not summed: the backend must supply them. */
export function sumNutrition(items: MealItem[]): Nutrition {
  const sum = (pick: (item: MealItem) => number | null): Measure => {
    const values = items.map(pick);
    if (values.some((v) => v === null)) return plain(null);
    return plain(
      Math.round(values.reduce<number>((acc, v) => acc + (v ?? 0), 0) * 10) /
        10,
    );
  };
  return {
    kcal: sum((i) => i.nutrition.kcal.value),
    protein_g: sum((i) => i.nutrition.protein_g.value),
    carbs_g: sum((i) => i.nutrition.carbs_g.value),
    fat_g: sum((i) => i.nutrition.fat_g.value),
  };
}

export function buildMeal(
  mealId: string,
  scenario: string,
  createdAt: string,
): Meal {
  const seed = seedFor(scenario);
  const items = seed.items.map((item) =>
    toItem(item, seed.intervals, seed.masks),
  );
  return {
    id: mealId,
    created_at: createdAt,
    image: seed.image
      ? {
          url: illustrationDataUrl(),
          expires_at: null,
          width: ILLUSTRATION_WIDTH,
          height: ILLUSTRATION_HEIGHT,
        }
      : null,
    items,
    totals: sumNutrition(items),
    // Safety is filled in by the mock backend from the saved profile (see mock.ts).
    safety: { status: seed.safety, profile_applied: false, matches: [] },
    stages: seed.stages,
  };
}

/** Synthetic history seeds: one late-evening and one morning meal, to exercise date boundaries. */
export function historySeeds(): { scenario: string; createdAt: string }[] {
  return [
    { scenario: "mixed", createdAt: "2026-11-20T23:30:00.000Z" },
    { scenario: "allergy", createdAt: "2026-11-21T08:15:00.000Z" },
  ];
}
