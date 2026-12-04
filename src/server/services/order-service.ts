/**
 * Order use cases. Owns authorization, validation and transactions. It talks to the database only
 * through repositories.
 */
import {
  Prisma,
  type MailboxStatus,
  type Order,
  type OrderStatus,
  type PrismaClient,
  type Provider,
} from "@/generated/prisma/client";
import type { Actor } from "@/domain/actor";
import { ForbiddenError, IdempotencyConflictError, NotFoundError } from "@/domain/errors";
import { assertTransition } from "@/domain/order/order-state-machine";
import {
  encodeOrderCursor,
  isOrderId,
  ORDERS_PAGE_SIZE,
  parseListOrdersQuery,
  type OrderFilters,
} from "@/domain/order/order-list";
import {
  buildMailboxAddresses,
  parseCreateOrderInput,
  samePayload,
  type CreateOrderInput,
} from "@/domain/order/order-input";
import {
  findOrderByCustomerAndKey,
  insertAuditEntry,
  insertMailboxes,
  findOrderDetail,
  insertOrder,
  listOrdersPage,
  lockOrderById,
  resetOrderForRetry,
} from "@/server/repositories/order-repository";
import { prisma } from "@/server/db";

export interface CreateOrderResult {
  order: Order;
  /** false when an earlier request with the same idempotency key already created the order */
  created: boolean;
}

/**
 * Creates a PENDING order with its mailboxes and first audit entry in one transaction.
 *
 * Idempotency: (customerId, idempotencyKey) is unique in the database. Two scenarios:
 *  - Sequential replay: the pre-check finds the order and returns it.
 *  - Concurrent identical requests: both pass the pre-check, and the second INSERT blocks on the
 *    unique index until the first commits. It then fails with P2002, its transaction rolls back
 *    (so no duplicate mailboxes or audit rows), and it returns the winner's order.
 * A replay with a different payload is rejected with IdempotencyConflictError.
 */
export async function createOrder(
  actor: Actor,
  rawInput: unknown,
  db: PrismaClient = prisma,
): Promise<CreateOrderResult> {
  if (actor.role !== "CUSTOMER") throw new ForbiddenError("Only customers can create orders");

  const input = parseCreateOrderInput(rawInput);
  const customerId = actor.userId;

  const existing = await findOrderByCustomerAndKey(db, customerId, input.idempotencyKey);
  if (existing) return replay(existing, input);

  try {
    const order = await db.$transaction(async (tx) => {
      const created = await insertOrder(tx, { customerId, ...input });
      await insertMailboxes(tx, created.id, buildMailboxAddresses(input.domain, input.mailboxCount));
      await insertAuditEntry(tx, {
        orderId: created.id,
        fromStatus: null,
        toStatus: "PENDING",
        actorUserId: customerId,
        actor: "customer",
        reason: "Order created",
      });
      return created;
    });
    return { order, created: true };
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    // Lost the race to a concurrent request with the same key. Return the order it committed.
    const winner = await findOrderByCustomerAndKey(db, customerId, input.idempotencyKey);
    if (!winner) throw err;
    return replay(winner, input);
  }
}

/**
 * Admin retry: FAILED -> PENDING, audited in the same transaction. The order row is locked, so two
 * simultaneous retries cannot both succeed. The second sees PENDING and is rejected by the state
 * machine. ACTIVE mailboxes are kept. Only FAILED ones are queued again.
 */
export async function retryOrder(
  actor: Actor,
  orderId: string,
  db: PrismaClient = prisma,
): Promise<Order> {
  if (actor.role !== "ADMIN") throw new ForbiddenError("Only admins can retry orders");
  if (!isOrderId(orderId)) throw new NotFoundError("Order not found");

  return db.$transaction(async (tx) => {
    const order = await lockOrderById(tx, orderId);
    if (!order) throw new NotFoundError("Order not found");

    assertTransition(order.status, "PENDING");
    const updated = await resetOrderForRetry(tx, orderId);
    await insertAuditEntry(tx, {
      orderId,
      fromStatus: order.status,
      toStatus: "PENDING",
      actorUserId: actor.userId,
      actor: "admin",
      reason: "Retry requested by admin",
    });
    return updated;
  });
}

function replay(existing: Order, input: CreateOrderInput): CreateOrderResult {
  if (!samePayload(existing, input)) throw new IdempotencyConflictError(existing.id);
  return { order: existing, created: false };
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export interface OrderListItem {
  id: string;
  domain: string;
  provider: Provider;
  mailboxCount: number;
  status: OrderStatus;
  attempts: number;
  createdAt: Date;
  customerEmail: string;
}

export interface OrderPage {
  orders: OrderListItem[];
  /** Opaque cursor for older orders, or null when this is the oldest page. */
  nextCursor: string | null;
  /** Opaque cursor for newer orders, or null when this is the newest page. */
  prevCursor: string | null;
  /** The validated filters this page was built with, for building links. */
  filters: OrderFilters;
}

export function toOrderListItem({
  customer,
  ...order
}: Omit<OrderListItem, "customerEmail"> & { customer: { email: string } }): OrderListItem {
  return { ...order, customerEmail: customer.email };
}

/**
 * One page of orders, newest first (ORDERS_PAGE_SIZE per page), optionally filtered by status
 * and provider. A customer only ever gets their own orders: the scope comes from the
 * authenticated actor, never from input. An admin gets every order. `rawQuery` holds untrusted
 * URL params (cursor, status, provider); anything invalid is a ValidationError. A cursor copied
 * from another list only sets a position, never the scope or the filters.
 */
export async function listOrders(actor: Actor, rawQuery: unknown, db: PrismaClient = prisma): Promise<OrderPage> {
  const { cursor, filters } = parseListOrdersQuery(rawQuery);
  const customerId = actor.role === "ADMIN" ? undefined : actor.userId;

  // One extra row says whether more rows exist in the direction we read, without a COUNT.
  const rows = await listOrdersPage(db, { customerId, filters, cursor, take: ORDERS_PAGE_SIZE + 1 });
  const more = rows.length > ORDERS_PAGE_SIZE;
  const backwards = cursor?.direction === "prev";
  const page = rows.slice(0, ORDERS_PAGE_SIZE).map(toOrderListItem);
  if (backwards) page.reverse();

  const first = page[0];
  const last = page.at(-1);
  // Forwards: newer rows exist if we came from a cursor. Backwards: older rows exist (the page we
  // came from), and newer ones exist if the backward read found an extra row.
  const hasNewer = backwards ? more : cursor !== undefined;
  const hasOlder = backwards ? cursor !== undefined : more;

  return {
    orders: page,
    nextCursor: hasOlder && last ? encodeOrderCursor({ ...last, direction: "next" }) : null,
    prevCursor: hasNewer && first ? encodeOrderCursor({ ...first, direction: "prev" }) : null,
    filters,
  };
}

export interface OrderDetail {
  id: string;
  domain: string;
  provider: Provider;
  mailboxCount: number;
  status: OrderStatus;
  attempts: number;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
  customerEmail: string;
  mailboxes: {
    id: string;
    address: string;
    status: MailboxStatus;
    attempts: number;
    error: string | null;
    provisionedAt: Date | null;
  }[];
  auditEntries: {
    id: string;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    actor: string;
    actorEmail: string | null;
    reason: string | null;
    createdAt: Date;
  }[];
}

/**
 * One order with its mailboxes and chronological audit history. Admins can open any order; a
 * customer only their own. Someone else's order, a missing order and a malformed id all give
 * the same NotFoundError, so a customer cannot even probe whether another order exists.
 */
export async function getOrderDetail(actor: Actor, rawId: unknown, db: PrismaClient = prisma): Promise<OrderDetail> {
  if (!isOrderId(rawId)) throw new NotFoundError("Order not found");
  const order = await findOrderDetail(db, rawId);
  if (!order || (actor.role !== "ADMIN" && order.customerId !== actor.userId)) {
    throw new NotFoundError("Order not found");
  }

  return {
    id: order.id,
    domain: order.domain,
    provider: order.provider,
    mailboxCount: order.mailboxCount,
    status: order.status,
    attempts: order.attempts,
    lastError: order.lastError,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    customerEmail: order.customer.email,
    mailboxes: order.mailboxes,
    auditEntries: order.auditEntries.map(({ actorUser, ...entry }) => ({ ...entry, actorEmail: actorUser?.email ?? null })),
  };
}
