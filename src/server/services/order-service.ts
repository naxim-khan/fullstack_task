/**
 * Order use cases. Owns authorization, validation and transactions. It talks to the database only
 * through repositories.
 */
import { Prisma, type Order, type OrderStatus, type PrismaClient, type Provider } from "@/generated/prisma/client";
import type { Actor } from "@/domain/actor";
import { ForbiddenError, IdempotencyConflictError, NotFoundError } from "@/domain/errors";
import { assertTransition } from "@/domain/order/order-state-machine";
import { encodeOrderCursor, ORDERS_PAGE_SIZE, parseListOrdersQuery } from "@/domain/order/order-list";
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
  /** Opaque cursor for the next page, or null on the last page. */
  nextCursor: string | null;
}

export function toOrderListItem({
  customer,
  ...order
}: Omit<OrderListItem, "customerEmail"> & { customer: { email: string } }): OrderListItem {
  return { ...order, customerEmail: customer.email };
}

/**
 * One page of orders, newest first (ORDERS_PAGE_SIZE per page). A customer only ever gets their
 * own orders: the scope comes from the authenticated actor, never from input. An admin gets
 * every order. `rawQuery` holds untrusted URL params; a bad cursor is a ValidationError. A
 * cursor copied from another customer's list only sets a position, never the scope.
 */
export async function listOrders(actor: Actor, rawQuery: unknown, db: PrismaClient = prisma): Promise<OrderPage> {
  const { cursor } = parseListOrdersQuery(rawQuery);
  const customerId = actor.role === "ADMIN" ? undefined : actor.userId;

  // One extra row tells us whether a next page exists, without a COUNT query.
  const rows = await listOrdersPage(db, { customerId, cursor, take: ORDERS_PAGE_SIZE + 1 });
  const page = rows.slice(0, ORDERS_PAGE_SIZE).map(toOrderListItem);
  const last = page.at(-1);

  return {
    orders: page,
    nextCursor: rows.length > ORDERS_PAGE_SIZE && last ? encodeOrderCursor(last) : null,
  };
}
