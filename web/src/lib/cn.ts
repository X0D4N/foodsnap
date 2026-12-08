/** Joins class names, dropping falsy values. Keeps component code free of a runtime dependency. */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
