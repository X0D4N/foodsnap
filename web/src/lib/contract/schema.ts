/**
 * PROVISIONAL API CONTRACT (frontend side).
 *
 * The final brief names the routes but not their JSON shapes. Every shape here is an
 * assumption that Member Four must confirm or replace (see docs/member-one/contract-handoff.md).
 * Keep all wire-format knowledge in this folder so a replacement touches one place.
 *
 * Wire format is snake_case, matching the backend. The UI consumes these types directly.
 */
import { z } from "zod";

export const ALLERGEN_GROUPS = [
  "gluten",
  "dairy",
  "egg",
  "peanuts",
  "tree_nuts",
  "soy",
  "fish",
  "shellfish",
  "sesame",
] as const;

export const DIETS = ["vegan", "vegetarian", "halal", "keto"] as const;

export const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;

export const IntervalSchema = z.discriminatedUnion("kind", [
  // Lower and upper bounds as the backend supplies them. Not converted to +/-.
  z.object({ kind: z.literal("bounds"), low: z.number(), high: z.number() }),
  // An estimate (the measure's value) with a symmetric margin.
  z.object({ kind: z.literal("symmetric"), margin: z.number().nonnegative() }),
]);

/** value === null means "not available" (distinct from a real zero). */
export const MeasureSchema = z.object({
  value: z.number().nullable(),
  interval: IntervalSchema.nullable(),
});

export const NutritionSchema = z.object({
  kcal: MeasureSchema,
  protein_g: MeasureSchema,
  carbs_g: MeasureSchema,
  fat_g: MeasureSchema,
});

export const FoodSourceSchema = z.object({
  id: z.string(),
  name: z.string(),
  dataset: z.string(),
  descriptor: z.string().nullable(),
});

export const ItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  grams: MeasureSchema,
  nutrition: NutritionSchema,
  classification_confidence: z.enum(CONFIDENCE_LEVELS).nullable(),
  match: z.object({
    status: z.enum(["confident", "needs_confirmation", "none"]),
    score: z.number().nullable(),
    source: FoodSourceSchema.nullable(),
  }),
  visible_ingredients: z.array(z.string()),
  hidden_ingredients: z.array(
    z.object({ name: z.string(), confidence: z.enum(CONFIDENCE_LEVELS) }),
  ),
  /** Polygon points normalised 0..1 against the oriented image. Null when no mask. */
  mask: z
    .object({ points: z.array(z.tuple([z.number(), z.number()])) })
    .nullable(),
  user_corrected: z.boolean(),
});

export const ImageSchema = z.object({
  url: z.string().nullable(),
  expires_at: z.string().nullable(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const SafetyMatchSchema = z.object({
  kind: z.enum(["allergen", "diet"]),
  key: z.string(),
  item_id: z.string().nullable(),
  ingredient: z.string(),
  source: z.enum(["visible", "hidden"]),
});

export const MealSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  image: ImageSchema.nullable(),
  items: z.array(ItemSchema),
  totals: NutritionSchema,
  safety: z.object({
    status: z.enum(["checked", "unknown", "failed"]),
    profile_applied: z.boolean(),
    matches: z.array(SafetyMatchSchema),
  }),
  stages: z.array(
    z.object({
      name: z.string(),
      status: z.enum(["ok", "skipped", "fallback", "failed"]),
    }),
  ),
});

export const JobSchema = z.object({
  id: z.string(),
  status: z.enum(["queued", "running", "succeeded", "failed"]),
  meal: MealSchema.nullable(),
  error: z
    .object({ code: z.string(), message: z.string(), retryable: z.boolean() })
    .nullable(),
});

export const AnalyzeResponseSchema = z.object({ job_id: z.string() });

export const ProfileSchema = z.object({
  allergies: z.array(z.enum(ALLERGEN_GROUPS)),
  diets: z.array(z.enum(DIETS)),
  training_consent: z.boolean(),
  updated_at: z.string().nullable(),
});

export const HistorySchema = z.object({
  items: z.array(MealSchema),
  next_cursor: z.string().nullable(),
});

export const DailySchema = z.object({
  date: z.string(),
  timezone: z.string(),
  meal_count: z.number().int().nonnegative(),
  totals: z.object({
    kcal: z.number(),
    protein_g: z.number(),
    carbs_g: z.number(),
    fat_g: z.number(),
  }),
});

export const FoodSearchSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      dataset: z.string(),
      descriptor: z.string().nullable(),
      kcal_per_100g: z.number(),
      score: z.number().nullable(),
    }),
  ),
});

export const DeletionSchema = z.object({
  status: z.enum(["accepted", "completed"]),
});

export type Interval = z.infer<typeof IntervalSchema>;
export type Measure = z.infer<typeof MeasureSchema>;
export type Nutrition = z.infer<typeof NutritionSchema>;
export type MealItem = z.infer<typeof ItemSchema>;
export type Meal = z.infer<typeof MealSchema>;
export type SafetyMatch = z.infer<typeof SafetyMatchSchema>;
export type Job = z.infer<typeof JobSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ProfileInput = Pick<
  Profile,
  "allergies" | "diets" | "training_consent"
>;
export type History = z.infer<typeof HistorySchema>;
export type DailyTotals = z.infer<typeof DailySchema>;
export type FoodCandidate = z.infer<typeof FoodSearchSchema>["items"][number];
export type Deletion = z.infer<typeof DeletionSchema>;
export type AllergenGroup = (typeof ALLERGEN_GROUPS)[number];
export type Diet = (typeof DIETS)[number];
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

/** Body of PATCH /v1/meals/{id}/items/{item_id}. Only fields the user changed are sent. */
export interface ItemCorrectionInput {
  name?: string;
  grams?: number;
}
