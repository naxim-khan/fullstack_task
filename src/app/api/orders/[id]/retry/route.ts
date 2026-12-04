import { NextResponse, type NextRequest } from "next/server";
import { ForbiddenError, UnauthenticatedError } from "@/domain/errors";
import { getCurrentUser } from "@/server/auth/session";
import { errorResponse } from "@/server/http/error-response";
import { isSameOriginRequest } from "@/server/http/same-origin";
import { retryOrder } from "@/server/services/order-service";

/**
 * POST /api/orders/:id/retry: admin-only FAILED → PENDING, audited (the existing retry service).
 * 200 { order }. 401 signed out, 403 not an admin or cross-site, 404 unknown or malformed id,
 * 409 INVALID_TRANSITION when the order is not FAILED.
 */
export async function POST(request: NextRequest, { params }: RouteContext<"/api/orders/[id]/retry">) {
  try {
    if (!isSameOriginRequest(request.headers)) throw new ForbiddenError("Cross-site request rejected");
    const user = await getCurrentUser();
    if (!user) throw new UnauthenticatedError();
    const { id } = await params;
    const order = await retryOrder({ userId: user.id, role: user.role }, id);
    return NextResponse.json({ order });
  } catch (err) {
    return errorResponse(err);
  }
}
