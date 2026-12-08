import type { z } from "zod";
import { API_BASE_URL } from "@/lib/config";
import { ApiError, type ApiErrorKind } from "./errors";

export const REQUEST_TIMEOUT_MS = 15_000;

type TokenProvider = () => Promise<string | null>;
let tokenProvider: TokenProvider = async () => null;

/** Set once by the auth provider. Requests never read tokens from storage directly. */
export function setAccessTokenProvider(provider: TokenProvider): void {
  tokenProvider = provider;
}

interface RequestOptions<T> {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, string | number | undefined>;
  json?: unknown;
  form?: FormData;
  schema?: z.ZodType<T>;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Set false on non-idempotent writes so the caller decides whether to retry. */
  allowEmptyBody?: boolean;
}

function kindForStatus(status: number): ApiErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 413 || status === 415 || status === 422)
    return "validation";
  return "service";
}

/** Retry-After may be delta-seconds or an HTTP date. Returns milliseconds or null. */
export function parseRetryAfter(
  header: string | null,
  now = Date.now(),
): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - now);
}

/** Pulls a short, safe message from an error envelope without echoing arbitrary HTML or tokens. */
function safeMessage(body: unknown): string {
  if (body && typeof body === "object") {
    const maybe = (body as { error?: { message?: unknown }; detail?: unknown })
      .error;
    if (
      maybe &&
      typeof maybe.message === "string" &&
      maybe.message.length <= 200
    ) {
      return maybe.message;
    }
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string" && detail.length <= 200) return detail;
  }
  return "";
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions<T> = {},
): Promise<T> {
  const {
    method = "GET",
    query,
    json,
    form,
    schema,
    signal,
    timeoutMs = REQUEST_TIMEOUT_MS,
  } = options;

  const url = new URL(
    `${API_BASE_URL}${path}`,
    typeof window === "undefined" ? "http://localhost" : window.location.origin,
  );
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  const token = await tokenProvider();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    body = form; // the browser sets the multipart boundary itself
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);
  const onExternalAbort = () => controller.abort("caller");
  signal?.addEventListener("abort", onExternalAbort);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (signal?.aborted) throw new ApiError("aborted", "Request cancelled");
    if (controller.signal.reason === "timeout")
      throw new ApiError("timeout", "Request timed out");
    if (err instanceof TypeError)
      throw new ApiError("network", "Network request failed");
    throw new ApiError("network", "Request failed");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }

  if (!response.ok) {
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    const kind = kindForStatus(response.status);
    const retryAfterMs = parseRetryAfter(response.headers.get("Retry-After"));
    throw new ApiError(kind, safeMessage(parsed), {
      status: response.status,
      retryAfterMs,
    });
  }

  if (response.status === 204) {
    if (schema)
      throw new ApiError("contract", "Unexpected empty response", {
        status: 204,
      });
    return undefined as T;
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiError("contract", "Response was not JSON", {
      status: response.status,
    });
  }
  if (!schema) return data as T;

  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    // Log the path only, never the payload: meal data and allergy profiles are sensitive.
    console.warn("API response did not match the provisional contract:", path);
    throw new ApiError("contract", "Unexpected response shape", {
      status: response.status,
    });
  }
  return parsed.data;
}

export type { ApiErrorKind };
