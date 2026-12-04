/**
 * Keyset pagination for order lists. Pure: no I/O.
 *
 * Orders are sorted by (createdAt DESC, id DESC). The id breaks ties, so orders created in the
 * same millisecond still have one strict order, and no row is skipped or repeated across pages.
 * The cursor is the (createdAt, id) of the last row on the previous page, as opaque base64url
 * JSON. Clients must not build cursors; any malformed or tampered cursor is a ValidationError.
 */
import { z } from "zod";
import { ValidationError } from "@/domain/errors";

export const ORDERS_PAGE_SIZE = 20;

export interface OrderCursor {
  createdAt: Date;
  id: string;
}

const cursorPayloadSchema = z.object({
  c: z.iso.datetime({ offset: false, precision: 3 }),
  i: z.uuid(),
});

const listOrdersQuerySchema = z.object({
  cursor: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .string()
      .max(200, "Invalid page cursor")
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid page cursor")
      .optional(),
  ),
});

export function encodeOrderCursor(cursor: OrderCursor): string {
  const payload = JSON.stringify({ c: cursor.createdAt.toISOString(), i: cursor.id });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeOrderCursor(raw: string): OrderCursor {
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
  const parsed = cursorPayloadSchema.safeParse(json);
  if (!parsed.success) throw invalidCursor();
  return { createdAt: new Date(parsed.data.c), id: parsed.data.i };
}

/** Validates list query params (e.g. from the URL). An empty cursor means the first page. */
export function parseListOrdersQuery(raw: unknown): { cursor: OrderCursor | undefined } {
  const parsed = listOrdersQuerySchema.safeParse(raw);
  if (!parsed.success) throw invalidCursor();
  const { cursor } = parsed.data;
  return { cursor: cursor ? decodeOrderCursor(cursor) : undefined };
}

function invalidCursor() {
  return new ValidationError([{ path: "cursor", message: "Invalid page cursor" }]);
}
