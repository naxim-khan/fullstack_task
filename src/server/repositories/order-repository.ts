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
