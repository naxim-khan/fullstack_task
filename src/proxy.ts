/**
 * Page-level auth gate (runs on Node.js before rendering).
 *
 * Why here and not only in the page: with Cache Components the page response streams a static
 * shell with status 200 first. A redirect() inside the page then reaches the browser as an
 * in-stream, client-side redirect. Checking the session here returns a real HTTP 307 before
 * anything renders.
 *
 * It resolves the session against the database (not just "is there a cookie"), so a cookie whose
 * session was logged out is rejected here too. Pages still call requireUser() as a second check.
 * API routes are excluded: they authenticate themselves and answer 401 JSON, not redirects.
 */
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/server/auth/cookie";
import { getUserBySessionToken } from "@/server/services/auth-service";

const PUBLIC_PATHS = new Set(["/login"]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const user = await getUserBySessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (PUBLIC_PATHS.has(pathname)) {
    return user ? NextResponse.redirect(new URL("/dashboard", request.url)) : NextResponse.next();
  }
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.next();
}

export const config = {
  // Everything except API routes, Next internals and public metadata files (the favicon must
  // load on the signed-out login page too).
  matcher: ["/((?!api/|_next/static|_next/image|favicon\\.ico|icon\\.svg).*)"],
};
