/**
 * Provisioning use cases run by the worker: claim one PENDING order, provision its mailboxes
 * through the provider strategy, then finish it as ACTIVE or FAILED.
 *
 * The claim and its audit entry commit in their own short transaction BEFORE any provider call.
 * Slow provider calls therefore never hold a row lock or an open transaction, and a crash after
 * the claim leaves a visible PROVISIONING order rather than a silently rolled-back one.
 */
import type { Order, PrismaClient } from "@/generated/prisma/client";
import { assertTransition } from "@/domain/order/order-state-machine";
import type { ProviderRegistry, ProvisionResult } from "@/server/providers/mailbox-provider";
import {
  finishProvisioning,
  insertAuditEntry,
  listFailedMailboxes,
  listUnprovisionedMailboxes,
  lockNextPendingOrderId,
  markOrderClaimed,
  recordMailboxFailure,
  recordMailboxSuccess,
} from "@/server/repositories/order-repository";
import { prisma } from "@/server/db";

export interface ProvisionOutcome {
  orderId: string;
  status: "ACTIVE" | "FAILED";
  provisioned: number;
  failed: number;
}

export interface ProvisioningOptions {
  /** Provider calls in flight at once for one order. */
  concurrency?: number;
}

export class LostClaimError extends Error {
  constructor(readonly orderId: string, readonly workerId: string) {
    super(`Worker ${workerId} no longer holds the claim on order ${orderId}`);
    this.name = "LostClaimError";
  }
}

const workerActor = (workerId: string) => `worker:${workerId}`;

/** Atomically moves the oldest PENDING order to PROVISIONING and audits it. Returns null if none. */
export async function claimNextOrder(
  workerId: string,
  db: PrismaClient = prisma,
): Promise<Order | null> {
  return db.$transaction(async (tx) => {
    const orderId = await lockNextPendingOrderId(tx);
    if (!orderId) return null;

    assertTransition("PENDING", "PROVISIONING");
    const order = await markOrderClaimed(tx, orderId, workerId);
    await insertAuditEntry(tx, {
      orderId,
      fromStatus: "PENDING",
      toStatus: "PROVISIONING",
      actorUserId: null,
      actor: workerActor(workerId),
      reason: `Claimed for provisioning (attempt ${order.attempts})`,
    });
    return order;
  });
}

/**
 * Provisions every mailbox of a claimed order that is not ACTIVE yet, so mailboxes that succeeded
 * on an earlier attempt are kept and not sent again. It records each mailbox result, then finishes
 * the order.
 */
export async function provisionClaimedOrder(
  order: Order,
  workerId: string,
  providers: ProviderRegistry,
  db: PrismaClient = prisma,
  { concurrency = 5 }: ProvisioningOptions = {},
): Promise<ProvisionOutcome> {
  const provider = providers[order.provider];
  const todo = await listUnprovisionedMailboxes(db, order.id);

  let provisioned = 0;
  for (let i = 0; i < todo.length; i += concurrency) {
    const batch = todo.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (mailbox) => {
        const result = await callProvider(() =>
          provider.provisionMailbox({ orderId: order.id, address: mailbox.address }),
        );
        if (result.ok) {
          // Await first, then add. `x += await y` reads x before the await, which loses updates
          // when the calls in a batch finish in parallel.
          const updated = await recordMailboxSuccess(db, mailbox.id, result.externalId);
          provisioned += updated;
        } else {
          await recordMailboxFailure(db, mailbox.id, result.error);
        }
      }),
    );
  }

  const failed = await listFailedMailboxes(db, order.id);
  const to = failed.length === 0 ? "ACTIVE" : "FAILED";
  assertTransition("PROVISIONING", to);

  const lastError =
    failed.length === 0
      ? null
      : `${failed.length} of ${order.mailboxCount} mailboxes failed. First: ${failed[0]?.address}: ${failed[0]?.error ?? "unknown error"}`;

  await db.$transaction(async (tx) => {
    const updated = await finishProvisioning(tx, order.id, workerId, to, lastError);
    if (updated === 0) throw new LostClaimError(order.id, workerId);
    await insertAuditEntry(tx, {
      orderId: order.id,
      fromStatus: "PROVISIONING",
      toStatus: to,
      actorUserId: null,
      actor: workerActor(workerId),
      reason: lastError ?? `All ${order.mailboxCount} mailboxes provisioned`,
    });
  });

  return { orderId: order.id, status: to, provisioned, failed: failed.length };
}

/** One worker iteration: claim the next order and provision it. Returns null when the queue is empty. */
export async function runOnce(
  workerId: string,
  providers: ProviderRegistry,
  db: PrismaClient = prisma,
  options?: ProvisioningOptions,
): Promise<ProvisionOutcome | null> {
  const order = await claimNextOrder(workerId, db);
  if (!order) return null;
  return provisionClaimedOrder(order, workerId, providers, db, options);
}

/** An unexpected throw from a provider counts as a failure of that mailbox, not of the worker. */
async function callProvider(call: () => Promise<ProvisionResult>): Promise<ProvisionResult> {
  try {
    return await call();
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
