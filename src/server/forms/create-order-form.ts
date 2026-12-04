/**
 * Maps a create-order form submission to the order service and back to form state. No Next.js
 * APIs here (the server action passes the user in), so it can be tested directly.
 *
 * - Signed out → a form error. Nothing is written.
 * - Validation → per-field errors, with the submitted values echoed back so the form keeps them.
 * - The idempotency key is always echoed back unchanged, so a retry after any failure reuses
 *   it. If the first attempt actually committed, the retry returns that order instead of a
 *   duplicate.
 */
import { ForbiddenError, IdempotencyConflictError, ValidationError } from "@/domain/errors";
import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/server/db";
import { createOrder } from "@/server/services/order-service";
import type { SessionUser } from "@/server/services/auth-service";

export const CREATE_ORDER_FIELDS = ["domain", "provider", "mailboxCount"] as const;
export type CreateOrderField = (typeof CREATE_ORDER_FIELDS)[number];

export interface CreateOrderFormValues {
  idempotencyKey: string;
  domain: string;
  provider: string;
  mailboxCount: string;
}

export interface CreateOrderFormState {
  values: CreateOrderFormValues;
  fieldErrors: Partial<Record<CreateOrderField, string>>;
  formError?: string;
  /** Increments on every failed submission, so the client can react (toast) to repeats. */
  attempt: number;
}

export type CreateOrderSubmission =
  | { ok: true; orderId: string; created: boolean }
  | { ok: false; state: CreateOrderFormState };

const MAX_ECHO = 300; // never echo back unbounded input

export function initialCreateOrderState(idempotencyKey: string): CreateOrderFormState {
  return { values: { idempotencyKey, domain: "", provider: "google", mailboxCount: "1" }, fieldErrors: {}, attempt: 0 };
}

export function readCreateOrderValues(formData: FormData): CreateOrderFormValues {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.slice(0, MAX_ECHO) : "";
  };
  return {
    idempotencyKey: text("idempotencyKey"),
    domain: text("domain"),
    provider: text("provider"),
    mailboxCount: text("mailboxCount"),
  };
}

export async function submitCreateOrder(
  user: Pick<SessionUser, "id" | "role"> | null,
  formData: FormData,
  previousAttempt = 0,
  db: PrismaClient = prisma,
): Promise<CreateOrderSubmission> {
  const values = readCreateOrderValues(formData);
  const fail = (patch: Pick<CreateOrderFormState, "fieldErrors"> & { formError?: string }): CreateOrderSubmission => ({
    ok: false,
    state: { values, ...patch, attempt: previousAttempt + 1 },
  });

  if (!user) {
    return fail({ fieldErrors: {}, formError: "Your session has ended. Sign in again, then resubmit the order." });
  }

  try {
    const { order, created } = await createOrder({ userId: user.id, role: user.role }, values, db);
    return { ok: true, orderId: order.id, created };
  } catch (err) {
    if (err instanceof ValidationError) {
      const fieldErrors: CreateOrderFormState["fieldErrors"] = {};
      let formError: string | undefined;
      for (const issue of err.issues) {
        const field = CREATE_ORDER_FIELDS.find((f) => f === issue.path);
        if (field) fieldErrors[field] ??= issue.message;
        else formError = "This form has expired. Reload the page and try again.";
      }
      return fail({ fieldErrors, formError });
    }
    if (err instanceof ForbiddenError) {
      return fail({ fieldErrors: {}, formError: "Only customer accounts can place orders." });
    }
    if (err instanceof IdempotencyConflictError) {
      return fail({
        fieldErrors: {},
        formError: "This form was already used for a different order. Start a new order to place another one.",
      });
    }
    console.error(err);
    return fail({ fieldErrors: {}, formError: "Something went wrong and the order may not have been placed. Submit again: it will not create a duplicate." });
  }
}
