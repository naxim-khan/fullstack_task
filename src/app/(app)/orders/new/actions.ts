"use server";

import { redirect } from "next/navigation";
import { withNotice } from "@/config/notices";
import { getCurrentUser } from "@/server/auth/session";
import { submitCreateOrder, type CreateOrderFormState } from "@/server/forms/create-order-form";

/**
 * Create-order server action. Thin: resolve the session, delegate to submitCreateOrder, redirect
 * on success. The user comes from the session cookie, never from the form. Next.js rejects
 * cross-site action calls by comparing Origin with Host.
 */
export async function createOrderAction(
  previous: CreateOrderFormState,
  formData: FormData,
): Promise<CreateOrderFormState> {
  const result = await submitCreateOrder(await getCurrentUser(), formData, previous.attempt);
  if (!result.ok) return result.state;
  redirect(withNotice("/orders", result.created ? "order-created" : "order-exists"));
}
