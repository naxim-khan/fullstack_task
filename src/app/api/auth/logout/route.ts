import { NextResponse, type NextRequest } from "next/server";
import { withNotice } from "@/config/notices";
import { ForbiddenError } from "@/domain/errors";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/session";
import { errorResponse } from "@/server/http/error-response";
import { isSameOriginRequest } from "@/server/http/same-origin";
import { logout } from "@/server/services/auth-service";

/**
 * POST /api/auth/logout: deletes the server-side session (the old cookie stops working
 * everywhere) and clears the cookie. HTML form: 303 to /login?notice=signed-out. JSON: 204.
 * Cross-site requests get 403 and change nothing, so no forced logout.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return errorResponse(new ForbiddenError("Cross-site request rejected"));
  }

  await logout(request.cookies.get(SESSION_COOKIE)?.value);

  const isJson = request.headers.get("content-type")?.includes("application/json") ?? false;
  const response = isJson
    ? new NextResponse(null, { status: 204 })
    : NextResponse.redirect(new URL(withNotice("/login", "signed-out"), request.url), 303);
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(new Date(0)), maxAge: 0 });
  return response;
}
