import type {
  DailyTotals,
  Deletion,
  FoodCandidate,
  History,
  Job,
  ItemCorrectionInput,
  Meal,
  Profile,
  ProfileInput,
} from "@/lib/contract/schema";

/**
 * The one interface the UI depends on. Live and mock adapters implement it, so the UI
 * never branches on mode and the two cannot drift silently (see contract tests).
 */
export interface FoodSnapApi {
  analyze(image: File, signal?: AbortSignal): Promise<string>;
  getJob(jobId: string, signal?: AbortSignal): Promise<Job>;
  correctItem(
    mealId: string,
    itemId: string,
    input: ItemCorrectionInput,
    signal?: AbortSignal,
  ): Promise<Meal>;
  searchFoods(query: string, signal?: AbortSignal): Promise<FoodCandidate[]>;
  getProfile(signal?: AbortSignal): Promise<Profile>;
  saveProfile(input: ProfileInput, signal?: AbortSignal): Promise<Profile>;
  listMeals(cursor: string | null, signal?: AbortSignal): Promise<History>;
  getDaily(
    date: string,
    timezone: string,
    signal?: AbortSignal,
  ): Promise<DailyTotals>;
  deleteMyData(signal?: AbortSignal): Promise<Deletion>;
}
