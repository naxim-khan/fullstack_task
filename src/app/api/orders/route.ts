import { NextResponse, type NextRequest } from "next/server";
import { ForbiddenError, UnauthenticatedError } from "@/domain/errors";
import { getCurrentUser } from "@/server/auth/session";
import { errorResponse } from "@/server/http/error-response";
import { isSameOriginRequest } from "@/server/http/same-origin";
import { createOrder, listOrders } from "@/server/services/order-service";

/**
 * GET /api/orders?status=…&provider=…&cursor=…
 *                           → 200 { orders, nextCursor, prevCursor, filters } (20 per page, newest first)
 * POST /api/orders (JSON)   → 201 { order } new, 200 { order } replay of the same key
 * Signed out: 401. A customer only ever sees and creates their own orders: the scope comes from
 * the session, never from the request.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new UnauthenticatedError();
    const params = request.nextUrl.searchParams;
    const page = await listOrders(
      { userId: user.id, role: user.role },
      {
        cursor: params.get("cursor") ?? undefined,
        status: params.get("status") ?? undefined,
        provider: params.get("provider") ?? undefined,
      },
    );
    return NextResponse.json(page);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request.headers)) throw new ForbiddenError("Cross-site request rejected");
    const user = await getCurrentUser();
    if (!user) throw new UnauthenticatedError();

    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      // An unparseable body becomes null, so validation rejects it with a 400.
    }
    const { order, created } = await createOrder({ userId: user.id, role: user.role }, body);
    return NextResponse.json({ order }, { status: created ? 201 : 200 });
  } catch (err) {
    return errorResponse(err);
  }
}
