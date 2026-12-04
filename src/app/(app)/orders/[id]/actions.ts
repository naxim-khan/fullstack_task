"use server";

import { redirect } from "next/navigation";
import { withNotice } from "@/config/notices";
import { getCurrentUser } from "@/server/auth/session";
import { submitRetryOrder, type RetryOrderFormState } from "@/server/forms/retry-order-form";

/**
 * Admin retry server action. Thin: session, then the existing retry service (which enforces
 * admin-only and FAILED-only and writes the audit entry in the same transaction), then reload the
 * order so the new status and audit entry show.
 */
export async function retryOrderAction(previous: RetryOrderFormState, formData: FormData): Promise<RetryOrderFormState> {
  const result = await submitRetryOrder(await getCurrentUser(), formData, previous.attempt);
  if (!result.ok) return result.state;
  redirect(withNotice(`/orders/${result.orderId}`, "order-retried"));
}
