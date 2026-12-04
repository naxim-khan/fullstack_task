/**
 * Order use cases. Owns authorization, validation and transactions. It talks to the database only
 * through repositories.
 */
import { Prisma, type Order, type PrismaClient } from "@/generated/prisma/client";
import type { Actor } from "@/domain/actor";
import { ForbiddenError, IdempotencyConflictError } from "@/domain/errors";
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

function replay(existing: Order, input: CreateOrderInput): CreateOrderResult {
  if (!samePayload(existing, input)) throw new IdempotencyConflictError(existing.id);
  return { order: existing, created: false };
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}
