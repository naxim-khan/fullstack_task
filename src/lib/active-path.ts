/**
 * Whether a nav link is the current page: an exact match, or (unless `exact`) a page nested
 * under it.
 */
export function isActivePath(pathname: string, href: string, exact = false): boolean {
  if (exact || href === "/") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
