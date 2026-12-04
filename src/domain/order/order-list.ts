/**
 * Order list query: filters and keyset pagination. Pure: no I/O.
 *
 * Orders are sorted by (createdAt DESC, id DESC). The id breaks ties, so orders created in the
 * same millisecond still have one strict order, and no row is skipped or repeated across pages.
 * A cursor is the (createdAt, id) of a boundary row plus a direction: "next" pages to older
 * rows, "prev" to newer ones. It is opaque base64url JSON. Clients must not build cursors, and
 * any malformed or tampered cursor is a ValidationError.
 *
 * Filters (status, provider) are separate URL params, not part of the cursor. Changing a filter
 * starts from the first page; paging keeps the filters (see listOrdersSearch).
 */
import { z } from "zod";
import type { OrderStatus, Provider } from "@/generated/prisma/enums";
import { ValidationError } from "@/domain/errors";

export const ORDERS_PAGE_SIZE = 20;

export type CursorDirection = "next" | "prev";

export interface OrderCursor {
  createdAt: Date;
  id: string;
  direction: CursorDirection;
}

export interface OrderFilters {
  status?: OrderStatus;
  provider?: Provider;
}

export const STATUS_FILTER_VALUES = ["pending", "provisioning", "active", "failed"] as const;
export const PROVIDER_FILTER_VALUES = ["google", "microsoft"] as const;

const cursorPayloadSchema = z.object({
  c: z.iso.datetime({ offset: false, precision: 3 }),
  i: z.uuid(),
  d: z.enum(["n", "p"]),
});

/** "" (an empty select or field) means "not set". Arrays (repeated params) are rejected. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

const listOrdersQuerySchema = z.object({
  cursor: optional(z.string().max(200).regex(/^[A-Za-z0-9_-]+$/)),
  status: optional(z.enum(STATUS_FILTER_VALUES)),
  provider: optional(z.enum(PROVIDER_FILTER_VALUES)),
});

export function encodeOrderCursor(cursor: OrderCursor): string {
  const payload = JSON.stringify({ c: cursor.createdAt.toISOString(), i: cursor.id, d: cursor.direction[0] });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeOrderCursor(raw: string): OrderCursor {
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalid("cursor", "Invalid page cursor");
  }
  const parsed = cursorPayloadSchema.safeParse(json);
  if (!parsed.success) throw invalid("cursor", "Invalid page cursor");
  return {
    createdAt: new Date(parsed.data.c),
    id: parsed.data.i,
    direction: parsed.data.d === "p" ? "prev" : "next",
  };
}

export interface ListOrdersQuery {
  cursor: OrderCursor | undefined;
  filters: OrderFilters;
}

/** Validates list query params (e.g. from the URL). Unknown params are ignored. */
export function parseListOrdersQuery(raw: unknown): ListOrdersQuery {
  const parsed = listOrdersQuerySchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = String(issue?.path[0] ?? "query");
    throw invalid(path, path === "cursor" ? "Invalid page cursor" : `Invalid ${path} filter`);
  }
  const { cursor, status, provider } = parsed.data;
  return {
    cursor: cursor ? decodeOrderCursor(cursor) : undefined,
    filters: {
      ...(status && { status: status.toUpperCase() as OrderStatus }),
      ...(provider && { provider: provider.toUpperCase() as Provider }),
    },
  };
}

/**
 * The query string for a list URL: filters first, then the cursor (if any). Used for every
 * pagination link, so paging keeps the filters. Filter forms omit the cursor, so changing a
 * filter starts from the first page.
 */
export function listOrdersSearch(filters: OrderFilters, cursor?: string | null): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status.toLowerCase());
  if (filters.provider) params.set("provider", filters.provider.toLowerCase());
  if (cursor) params.set("cursor", cursor);
  const search = params.toString();
  return search ? `?${search}` : "";
}

const orderIdSchema = z.uuid();

/**
 * An order id from a URL or form. Anything that is not a UUID cannot name an order, so it is
 * reported as not found (and never reaches a ::uuid cast in SQL).
 */
export function isOrderId(value: unknown): value is string {
  return orderIdSchema.safeParse(value).success;
}

function invalid(path: string, message: string) {
  return new ValidationError([{ path, message }]);
}
