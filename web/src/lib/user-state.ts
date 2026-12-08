/**
 * Any per-user browser state must use this prefix so it can be cleared on sign-out or when the
 * account changes. Never store tokens, meal results or allergy profiles outside this prefix.
 */
export const USER_STATE_PREFIX = "foodsnap.user:";

export function clearUserScopedState(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(USER_STATE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => window.sessionStorage.removeItem(key));
  } catch {
    // Storage blocked (private mode, disabled site data): nothing persisted to clear.
  }
}
