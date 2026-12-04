/**
 * Next.js glue for sessions: the cookie name and attributes, and request-scoped resolution of
 * the signed-in user for Server Components and route handlers. Logic lives in auth-service.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserBySessionToken, type SessionUser } from "@/server/services/auth-service";
import { SESSION_COOKIE } from "./cookie";

export { SESSION_COOKIE, sessionCookieOptions } from "./cookie";

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getUserBySessionToken(token);
});

/**
 * For protected pages: redirects to /login when nobody is signed in. src/proxy.ts normally
 * redirects first with a real 307. This is the second check, in case a matcher change ever
 * leaves a page uncovered.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
