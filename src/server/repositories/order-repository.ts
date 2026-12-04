/**
 * Prisma access for orders, mailboxes and audit entries. No business rules: callers (services)
 * decide what to write. Every function takes a client so it can run inside a transaction.
 */
import type { OrderStatus, Prisma, PrismaClient, Provider } from "@/generated/prisma/client";

export type Db = PrismaClient | Prisma.TransactionClient;

export interface NewOrder {
  customerId: string;
  idempotencyKey: string;
  domain: string;
  provider: Provider;
  mailboxCount: number;
}

export interface NewAuditEntry {
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorUserId: string | null;
  actor: string;
  reason?: string;
}

export function findOrderByCustomerAndKey(db: Db, customerId: string, idempotencyKey: string) {
  return db.order.findUnique({
    where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
  });
}

export function insertOrder(db: Db, data: NewOrder) {
  return db.order.create({ data: { ...data, status: "PENDING" } });
}

export function insertMailboxes(db: Db, orderId: string, addresses: readonly string[]) {
  return db.mailbox.createMany({
    data: addresses.map((address) => ({ orderId, address })),
  });
}

export function insertAuditEntry(db: Db, entry: NewAuditEntry) {
  return db.auditEntry.create({ data: entry });
}

// ---------------------------------------------------------------------------------------------
// Provisioning / worker

/**
 * Locks the oldest PENDING order for this transaction and returns its id. SKIP LOCKED makes
 * concurrent workers skip a row another worker is claiming, instead of waiting or taking it twice.
 */
export async function lockNextPendingOrderId(tx: Prisma.TransactionClient): Promise<string | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "orders"
    WHERE status = 'PENDING'
    ORDER BY created_at, id
    LIMIT 1
    FOR UPDATE SKIP LOCKED`;
  return rows[0]?.id ?? null;
}

/** Locks one order row for this transaction. Concurrent writers to that row wait. */
export async function lockOrderById(tx: Prisma.TransactionClient, orderId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "orders" WHERE id = ${orderId}::uuid FOR UPDATE`;
  if (!rows[0]) return null;
  return tx.order.findUnique({ where: { id: orderId } });
}

export function markOrderClaimed(tx: Prisma.TransactionClient, orderId: string, workerId: string) {
  return tx.order.update({
    where: { id: orderId },
    data: {
      status: "PROVISIONING",
      claimedBy: workerId,
      claimedAt: new Date(),
      attempts: { increment: 1 },
    },
  });
}

/** Mailboxes that still need a provider call. ACTIVE ones are never sent again. */
export function listUnprovisionedMailboxes(db: Db, orderId: string) {
  return db.mailbox.findMany({
    where: { orderId, status: { not: "ACTIVE" } },
    orderBy: { address: "asc" },
  });
}

/** Guarded by `status <> ACTIVE`: a mailbox can only become ACTIVE once. Returns rows updated. */
export async function recordMailboxSuccess(db: Db, mailboxId: string, externalId: string) {
  const { count } = await db.mailbox.updateMany({
    where: { id: mailboxId, status: { not: "ACTIVE" } },
    data: {
      status: "ACTIVE",
      externalId,
      error: null,
      provisionedAt: new Date(),
      attempts: { increment: 1 },
    },
  });
  return count;
}

export async function recordMailboxFailure(db: Db, mailboxId: string, error: string) {
  const { count } = await db.mailbox.updateMany({
    where: { id: mailboxId, status: { not: "ACTIVE" } },
    data: { status: "FAILED", error, attempts: { increment: 1 } },
  });
  return count;
}

export function listFailedMailboxes(db: Db, orderId: string) {
  return db.mailbox.findMany({
    where: { orderId, status: "FAILED" },
    orderBy: { address: "asc" },
  });
}

/**
 * Finishes provisioning. It only updates when this worker still holds the claim
 * (status PROVISIONING, claimed_by = workerId). Returns rows updated: 0 means the claim was lost.
 */
export async function finishProvisioning(
  tx: Prisma.TransactionClient,
  orderId: string,
  workerId: string,
  to: "ACTIVE" | "FAILED",
  lastError: string | null,
) {
  const { count } = await tx.order.updateMany({
    where: { id: orderId, status: "PROVISIONING", claimedBy: workerId },
    data: { status: to, lastError },
  });
  return count;
}

/** Retry: FAILED -> PENDING. Failed mailboxes go back to PENDING; ACTIVE mailboxes are untouched. */
export async function resetOrderForRetry(tx: Prisma.TransactionClient, orderId: string) {
  await tx.mailbox.updateMany({
    where: { orderId, status: "FAILED" },
    data: { status: "PENDING" },
  });
  return tx.order.update({
    where: { id: orderId },
    data: { status: "PENDING", claimedBy: null, claimedAt: null },
  });
}

/** Order count and mailbox total per status. `customerId` undefined means every customer. */
export function countOrdersByStatus(db: Db, customerId: string | undefined) {
  return db.order.groupBy({
    by: ["status"],
    where: customerId === undefined ? {} : { customerId },
    _count: { _all: true },
    _sum: { mailboxCount: true },
  });
}

const ORDER_LIST_SELECT = {
  id: true,
  domain: true,
  provider: true,
  mailboxCount: true,
  status: true,
  attempts: true,
  createdAt: true,
  customer: { select: { email: true } },
} as const;

/**
 * One page of orders, filtered and sorted in PostgreSQL. `customerId` undefined means every
 * customer (admins only; the service decides). Filters combine with AND.
 *
 * direction "next" (or no cursor): rows after the cursor in (created_at DESC, id DESC) order:
 *   created_at <= c AND (created_at < c OR (created_at = c AND id < i))
 *   ORDER BY created_at DESC, id DESC LIMIT take
 * direction "prev": rows before the cursor, read in the opposite order, so LIMIT keeps the ones
 * nearest the cursor. The service reverses them back to newest-first:
 *   created_at >= c AND (created_at > c OR (created_at = c AND id > i))
 *   ORDER BY created_at ASC, id ASC LIMIT take
 *
 * The redundant `created_at <=/>= c` gives the planner a range bound on the
 * (…, created_at DESC, id DESC) indexes, so the scan starts at the cursor.
 */
export function listOrdersPage(
  db: Db,
  {
    customerId,
    filters = {},
    cursor,
    take,
  }: {
    customerId: string | undefined;
    filters?: { status?: OrderStatus; provider?: Provider };
    cursor?: { createdAt: Date; id: string; direction: "next" | "prev" };
    take: number;
  },
) {
  const backwards = cursor?.direction === "prev";
  const sort = backwards ? "asc" : "desc";
  return db.order.findMany({
    where: {
      ...(customerId !== undefined && { customerId }),
      ...(filters.status && { status: filters.status }),
      ...(filters.provider && { provider: filters.provider }),
      ...(cursor &&
        (backwards
          ? {
              createdAt: { gte: cursor.createdAt },
              OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }],
            }
          : {
              createdAt: { lte: cursor.createdAt },
              OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
            })),
    },
    orderBy: [{ createdAt: sort }, { id: sort }],
    take,
    select: ORDER_LIST_SELECT,
  });
}

/** One order with its mailboxes (by address) and audit history (oldest first, id breaks ties). */
export function findOrderDetail(db: Db, orderId: string) {
  return db.order.findUnique({
    where: { id: orderId },
    include: {
      customer: { select: { email: true } },
      mailboxes: {
        orderBy: { address: "asc" },
        select: { id: true, address: true, status: true, attempts: true, error: true, provisionedAt: true },
      },
      auditEntries: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          actor: true,
          reason: true,
          createdAt: true,
          actorUser: { select: { email: true } },
        },
      },
    },
  });
}
