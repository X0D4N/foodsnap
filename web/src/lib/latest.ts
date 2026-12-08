/**
 * Guards against out-of-order responses. Start a request with next(); when its response arrives,
 * apply it only if isCurrent(token) is still true. Used for upload replacement, food search and
 * correction saves so a slow old response never overwrites newer state.
 */
export interface LatestGuard {
  next(): number;
  isCurrent(token: number): boolean;
  invalidate(): void;
}

export function createLatestGuard(): LatestGuard {
  let current = 0;
  return {
    next() {
      current += 1;
      return current;
    },
    isCurrent(token) {
      return token === current;
    },
    invalidate() {
      current += 1;
    },
  };
}
