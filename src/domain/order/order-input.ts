/**
 * Validation and normalization of the order creation form. Pure: no I/O.
 * The customer id is never part of this input: the service takes it from the authenticated caller.
 */
import { z } from "zod";
import type { Provider } from "@/generated/prisma/enums";
import { ValidationError } from "@/domain/errors";

export const MIN_MAILBOXES = 1;
export const MAX_MAILBOXES = 50;

// Hostname with at least one dot. Each label has 1-63 chars [a-z0-9-] and no leading or trailing
// hyphen. The TLD is alphabetic.
const DOMAIN_RE = /^(?=.{1,253}$)(?:(?!-)[a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/;

const PROVIDER_MAP = { google: "GOOGLE", microsoft: "MICROSOFT" } as const satisfies Record<
  string,
  Provider
>;

export const createOrderInputSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Idempotency key must be at least 8 characters")
    .max(128, "Idempotency key must be at most 128 characters")
    .regex(/^[A-Za-z0-9._:-]+$/, "Idempotency key has invalid characters"),
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(DOMAIN_RE, "Enter a valid domain, e.g. example.com"),
  provider: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.enum(["google", "microsoft"], "Provider must be google or microsoft"))
    .transform((p): Provider => PROVIDER_MAP[p]),
  // Accept numbers, and digit-only strings from HTML forms ("5"). Do not use z.coerce: Number(true)
  // and Number([1]) are both 1, which would let booleans and arrays through.
  mailboxCount: z.preprocess(
    (v) => (typeof v === "string" && /^\s*\d+\s*$/.test(v) ? Number(v) : v),
    z
      .number("Mailbox count must be a number")
      .int("Mailbox count must be a whole number")
      .min(MIN_MAILBOXES, `Mailbox count must be at least ${MIN_MAILBOXES}`)
      .max(MAX_MAILBOXES, `Mailbox count must be at most ${MAX_MAILBOXES}`),
  ),
});
// Unknown keys (e.g. a smuggled `customerId`) are stripped by z.object's default behaviour.

export type CreateOrderInput = z.output<typeof createOrderInputSchema>;

export function parseCreateOrderInput(raw: unknown): CreateOrderInput {
  const result = createOrderInputSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return result.data;
}

/** True when a stored order was created from the same normalized payload. */
export function samePayload(
  a: Pick<CreateOrderInput, "domain" | "provider" | "mailboxCount">,
  b: Pick<CreateOrderInput, "domain" | "provider" | "mailboxCount">,
): boolean {
  return a.domain === b.domain && a.provider === b.provider && a.mailboxCount === b.mailboxCount;
}

/** Deterministic mailbox addresses for an order: mailbox01@domain ... mailboxNN@domain. */
export function buildMailboxAddresses(domain: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `mailbox${String(i + 1).padStart(2, "0")}@${domain}`);
}
