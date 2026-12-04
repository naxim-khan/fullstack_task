/**
 * Maps the admin "Retry" form to the existing retry service, and errors to a message for the
 * page. The user is a parameter (no Next.js APIs), so it is testable directly. Authorization
 * stays in retryOrder: a customer is refused there even if they post this form by hand.
 */
import { ForbiddenError, NotFoundError } from "@/domain/errors";
import { InvalidTransitionError } from "@/domain/order/order-state-machine";
import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { retryOrder } from "@/server/services/order-service";
import type { SessionUser } from "@/server/services/auth-service";

export interface RetryOrderFormState {
  error?: string;
  /** Increments on every failed attempt, so the client toasts repeats too. */
  attempt: number;
}

export type RetryOrderSubmission = { ok: true; orderId: string } | { ok: false; state: RetryOrderFormState };

export async function submitRetryOrder(
  user: Pick<SessionUser, "id" | "role"> | null,
  formData: FormData,
  previousAttempt = 0,
  db: PrismaClient = prisma,
): Promise<RetryOrderSubmission> {
  const fail = (error: string): RetryOrderSubmission => ({ ok: false, state: { error, attempt: previousAttempt + 1 } });
  if (!user) return fail("Your session has ended. Sign in again to retry this order.");

  const orderId = formData.get("orderId");
  try {
    const order = await retryOrder({ userId: user.id, role: user.role }, typeof orderId === "string" ? orderId : "", db);
    return { ok: true, orderId: order.id };
  } catch (err) {
    if (err instanceof ForbiddenError) return fail("Only admins can retry orders.");
    if (err instanceof NotFoundError) return fail("This order no longer exists.");
    if (err instanceof InvalidTransitionError) {
      return fail("Only failed orders can be retried. This order may already have been retried; refresh to see its status.");
    }
    console.error(err);
    return fail("Something went wrong. The order was not retried.");
  }
}
