/**
 * Per-tab demo scenario selection (mock builds only). Stored in sessionStorage and broadcast with a
 * window event so React components can subscribe through useSyncExternalStore.
 */
export const MOCK_SCENARIO_STORAGE_KEY = "foodsnap.mockScenario";
const CHANGE_EVENT = "foodsnap:scenario-change";
export const DEFAULT_SCENARIO = "mixed";

export function readScenario(): string {
  try {
    return (
      window.sessionStorage.getItem(MOCK_SCENARIO_STORAGE_KEY) ??
      DEFAULT_SCENARIO
    );
  } catch {
    return DEFAULT_SCENARIO;
  }
}

export function writeScenario(value: string): void {
  try {
    window.sessionStorage.setItem(MOCK_SCENARIO_STORAGE_KEY, value);
  } catch {
    // Storage blocked: the change still applies for this page view.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeScenario(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
}
