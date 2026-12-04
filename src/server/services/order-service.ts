/**
 * Order use cases. Owns authorization, validation and transactions. It talks to the database only
 * through repositories.
 */
import { Prisma, type Order, type PrismaClient } from "@/generated/prisma/client";
import type { Actor } from "@/domain/actor";
import { ForbiddenError, IdempotencyConflictError, NotFoundError } from "@/domain/errors";
import { assertTransition } from "@/domain/order/order-state-machine";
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
