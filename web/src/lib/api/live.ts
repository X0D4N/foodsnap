import {
  AnalyzeResponseSchema,
  DailySchema,
  DeletionSchema,
  FoodSearchSchema,
  HistorySchema,
  JobSchema,
  MealSchema,
  ProfileSchema,
} from "@/lib/contract/schema";
import type { FoodSnapApi } from "./types";
import { apiRequest } from "./http";

/**
 * Live adapter. Routes come from the brief. Request and response shapes are PROVISIONAL
 * until Member Four publishes the OpenAPI document (see docs/member-one/contract-handoff.md).
 */
export const liveApi: FoodSnapApi = {
  async analyze(image, signal) {
    // Multipart field name "image" is a provisional guess. Posted once per user submission;
    // deliberately not retried, because a POST may already have created a job.
    const form = new FormData();
    form.append("image", image, image.name);
    const res = await apiRequest("/v1/analyze", {
      method: "POST",
      form,
      schema: AnalyzeResponseSchema,
      signal,
      timeoutMs: 60_000,
    });
    return res.job_id;
  },

  getJob(jobId, signal) {
    return apiRequest(`/v1/jobs/${encodeURIComponent(jobId)}`, {
      schema: JobSchema,
      signal,
    });
  },

  correctItem(mealId, itemId, input, signal) {
    return apiRequest(
      `/v1/meals/${encodeURIComponent(mealId)}/items/${encodeURIComponent(itemId)}`,
      { method: "PATCH", json: input, schema: MealSchema, signal },
    );
  },

  searchFoods(query, signal) {
    return apiRequest("/v1/foods/search", {
      query: { q: query },
      schema: FoodSearchSchema,
      signal,
    }).then((res) => res.items);
  },

  getProfile(signal) {
    return apiRequest("/v1/profile", { schema: ProfileSchema, signal });
  },

  saveProfile(input, signal) {
    return apiRequest("/v1/profile", {
      method: "PUT",
      json: input,
      schema: ProfileSchema,
      signal,
    });
  },

  listMeals(cursor, signal) {
    return apiRequest("/v1/meals", {
      query: { cursor: cursor ?? undefined, limit: 10 },
      schema: HistorySchema,
      signal,
    });
  },

  getDaily(date, timezone, signal) {
    return apiRequest("/v1/meals/daily", {
      query: { date, tz: timezone },
      schema: DailySchema,
      signal,
    });
  },

  deleteMyData(signal) {
    return apiRequest("/v1/me/data", {
      method: "DELETE",
      schema: DeletionSchema,
      signal,
    });
  },
};
