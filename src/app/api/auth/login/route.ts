import { NextResponse, type NextRequest } from "next/server";
import { withNotice } from "@/config/notices";
import { DomainError, ForbiddenError } from "@/domain/errors";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/session";
import { errorResponse } from "@/server/http/error-response";
import { isSameOriginRequest } from "@/server/http/same-origin";
import { login } from "@/server/services/auth-service";

/**
 * POST /api/auth/login
 * - HTML form (no JS needed): 303 to /dashboard?notice=signed-in, or back to /login?error=invalid.
 * - JSON: 200 { user } or the standard error body (400 / 401).
 * - Cross-site requests: 403, so no login CSRF.
 * Sets the http-only session cookie on success and revokes the session the browser already had.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return errorResponse(new ForbiddenError("Cross-site request rejected"));
  }
  const isJson = request.headers.get("content-type")?.includes("application/json") ?? false;

  try {
    const { token, expiresAt, user } = await login(await readBody(request, isJson), {
      previousToken: request.cookies.get(SESSION_COOKIE)?.value,
    });

    const response = isJson
      ? NextResponse.json({ user })
      : NextResponse.redirect(new URL(withNotice("/dashboard", "signed-in"), request.url), 303);
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return response;
  } catch (err) {
    if (isJson) return errorResponse(err);
    if (err instanceof DomainError) {
      return NextResponse.redirect(new URL("/login?error=invalid", request.url), 303);
    }
    throw err;
  }
}

/** Unparseable bodies (bad JSON, text/plain, etc.) become null, so validation rejects them. */
async function readBody(request: NextRequest, isJson: boolean): Promise<unknown> {
  try {
    return isJson ? await request.json() : Object.fromEntries(await request.formData());
  } catch {
    return null;
  }
}
