import { API_MODE } from "@/lib/config";
import { liveApi } from "./live";
import { mockApi } from "./mock";
import type { FoodSnapApi } from "./types";

/**
 * The single entry point the UI imports. Mode is fixed at build time by NEXT_PUBLIC_API_MODE.
 * Mock code never runs in a live build's requests because the branch is decided by config.
 */
export const api: FoodSnapApi = API_MODE === "mock" ? mockApi : liveApi;

export type { FoodSnapApi } from "./types";
export {
  ApiError,
  describeApiError,
  isApiError,
  type ApiErrorKind,
} from "./errors";
