/** Session cookie name and attributes. Shared by route handlers, pages and the proxy. */
export const SESSION_COOKIE = "mom_session";

/** httpOnly: JavaScript cannot read it. sameSite=lax: not sent on cross-site POSTs. */
export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  };
}
