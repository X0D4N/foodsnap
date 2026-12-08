import { ACCEPTED_IMAGE_TYPES, IMAGE_MAX_BYTES } from "@/lib/config";

export type ImageProblem = "empty" | "unsupported" | "too_large";

/** Client-side feedback only. The backend remains the authority on accepted images. */
export function imageProblem(file: {
  size: number;
  type: string;
}): ImageProblem | null {
  if (file.size === 0) return "empty";
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type))
    return "unsupported";
  if (file.size > IMAGE_MAX_BYTES) return "too_large";
  return null;
}

export function imageProblemMessage(problem: ImageProblem): string {
  switch (problem) {
    case "empty":
      return "That file is empty. Choose a different photo.";
    case "unsupported":
      return "That file type is not supported. Use a JPEG, PNG or WebP photo.";
    case "too_large":
      return `That photo is larger than ${IMAGE_MAX_BYTES / (1024 * 1024)} MB. Choose a smaller photo.`;
  }
}

export const GRAMS_MAX = 5000;

export type GramsResult =
  { ok: true; value: number } | { ok: false; message: string };

export function parseGrams(text: string): GramsResult {
  const trimmed = text.trim();
  if (trimmed === "")
    return { ok: false, message: "Enter the weight in grams." };
  const value = Number(trimmed);
  if (!Number.isFinite(value))
    return { ok: false, message: "Enter a number of grams." };
  if (value <= 0)
    return { ok: false, message: "Grams must be more than zero." };
  if (value > GRAMS_MAX)
    return { ok: false, message: `Grams must be ${GRAMS_MAX} or less.` };
  return { ok: true, value: Math.round(value * 10) / 10 };
}

export const NAME_MAX = 120;

export function validateItemName(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) return "Enter a name for this item.";
  if (trimmed.length > NAME_MAX)
    return `Keep the name to ${NAME_MAX} characters or fewer.`;
  return null;
}
