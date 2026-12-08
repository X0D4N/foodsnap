/**
 * Public client configuration only. Nothing here may be a secret: every NEXT_PUBLIC_ value
 * is shipped to the browser. Service-role keys, DB credentials and provider keys never belong
 * in this app.
 */
export type ApiMode = "mock" | "live";

export const API_MODE: ApiMode =
  process.env.NEXT_PUBLIC_API_MODE === "mock" ? "mock" : "live";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? ""
).replace(/\/+$/, "");
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Provisional upload limits. The backend's real limits are a contract question (see handoff doc). */
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export function liveConfigError(): string | null {
  if (API_MODE === "mock") return null;
  if (!API_BASE_URL)
    return "NEXT_PUBLIC_API_BASE_URL is not set for this build.";
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return "Sign-in is not configured: NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is missing.";
  }
  return null;
}
