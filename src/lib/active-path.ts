/**
 * Whether a nav link is the current page: an exact match or a page nested under it, unless the
 * path falls under one of `except` (paths owned by another link).
 */
export function isActivePath(pathname: string, href: string, except: readonly string[] = []): boolean {
  if (except.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
