/**
 * Joins class names, skipping falsy values. It does not resolve conflicting Tailwind classes
 * (no tailwind-merge dependency), so components put caller classes last and callers should
 * add classes, not override a variant's colors or sizes.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
