/** Desktop sidebar preference, kept in a non-sensitive cookie so the server renders it right away. */
export const SIDEBAR_COOKIE = "mom_sidebar";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function parseSidebarCollapsed(value: string | undefined): boolean {
  return value === "collapsed";
}

export function sidebarCookie(collapsed: boolean): string {
  return `${SIDEBAR_COOKIE}=${collapsed ? "collapsed" : "expanded"}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax`;
}
