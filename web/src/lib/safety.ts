import type { Meal, SafetyMatch } from "@/lib/contract/schema";

/**
 * Turns the backend's safety block into display states. The browser never decides allergen or
 * diet outcomes from food names; it only states what the backend returned.
 *
 * Tones: "warning" = backend found a match; "caution" = the check did not give a usable answer;
 * "neutral" = checked and no match. There is deliberately no "safe" or green state.
 */
export type SafetyTone = "warning" | "caution" | "neutral";

export interface SafetyView {
  tone: SafetyTone;
  title: string;
  body: string;
  matches: SafetyMatch[];
}

export const DISCLAIMER =
  "FoodSnap identifies ingredients from a photo, and it can miss allergens or hidden ingredients. This is an assistive warning, not medical advice. A missing flag is not evidence that a meal is safe.";

export const ALLERGEN_LABELS: Record<string, string> = {
  gluten: "Gluten",
  dairy: "Dairy",
  egg: "Egg",
  peanuts: "Peanuts",
  tree_nuts: "Tree nuts",
  soy: "Soy",
  fish: "Fish",
  shellfish: "Shellfish",
  sesame: "Sesame",
  vegan: "Vegan",
  vegetarian: "Vegetarian",
  halal: "Halal",
  keto: "Keto",
};

export function safetyView(safety: Meal["safety"]): SafetyView {
  const allergens = safety.matches.filter((m) => m.kind === "allergen");
  const diets = safety.matches.filter((m) => m.kind === "diet");

  if (safety.status === "failed") {
    return {
      tone: "caution",
      title: "Allergen check did not complete",
      body: "This photo result does not tell you whether the meal is safe for your allergies or diet. Check the ingredients yourself.",
      matches: [],
    };
  }
  if (safety.status === "unknown") {
    return {
      tone: "caution",
      title: "Allergen status unknown",
      body: safety.profile_applied
        ? "The allergen check could not decide for this meal. Check the ingredients yourself."
        : "No allergy or diet profile was applied, so no allergen check was made. Save your profile to get profile warnings.",
      matches: [],
    };
  }
  if (allergens.length > 0 || diets.length > 0) {
    const parts: string[] = [];
    if (allergens.length > 0) parts.push("an allergen from your profile");
    if (diets.length > 0) parts.push("an item that may not fit your diet");
    return {
      tone: "warning",
      title: "Possible match with your profile",
      body: `The photo analysis found ${parts.join(" and ")}. Check the ingredients listed below before you eat.`,
      matches: [...allergens, ...diets],
    };
  }
  return {
    tone: "neutral",
    title: safety.profile_applied
      ? "No match found by the photo analysis"
      : "No profile applied",
    body: safety.profile_applied
      ? "No profile match was identified. This does not mean the meal is free of allergens or safe for your diet."
      : "No allergy or diet profile was applied to this result.",
    matches: [],
  };
}

export function matchLabel(match: SafetyMatch): string {
  const key = ALLERGEN_LABELS[match.key] ?? match.key;
  const kind = match.kind === "allergen" ? "Allergen" : "Diet";
  const where = match.source === "hidden" ? "possibly hidden" : "visible";
  return `${kind}: ${key} (${where} ingredient: ${match.ingredient})`;
}
