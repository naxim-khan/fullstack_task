import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/domain/actor";
import { ForbiddenError, NotFoundError } from "@/domain/errors";
import { InvalidTransitionError } from "@/domain/order/order-state-machine";
import { prisma } from "@/server/db";
import { lockNextPendingOrderId } from "@/server/repositories/order-repository";
import { createOrder, retryOrder } from "@/server/services/order-service";
import {
  claimNextOrder,
  LostClaimError,
  runOnce,
} from "@/server/services/provisioning-service";
import { countBy, resetDatabase, scriptedRegistry } from "./helpers";

const run = promisify(execFile);

let alice: Actor;
let bob: Actor;
let admin: Actor;

let keySeq = 0;
async function newOrder(
  customer: Actor,
  overrides: Partial<{ domain: string; provider: string; mailboxCount: number }> = {},
) {
  const { order } = await createOrder(customer, {
    idempotencyKey: `test-key-${++keySeq}`,
    domain: "example.com",
    provider: "google",
    mailboxCount: 3,
    ...overrides,
  });
  return order;
}

async function auditTrail(orderId: string) {
  const rows = await prisma.auditEntry.findMany({
    where: { orderId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map((r) => `${r.fromStatus ?? "∅"}->${r.toStatus} by ${r.actor}`);
}

beforeEach(async () => {
  ({ alice, bob, admin } = await resetDatabase());
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("provisioning worker", () => {
  it("returns null when there is nothing to claim", async () => {
    expect(await runOnce("w1", scriptedRegistry())).toBeNull();
  });

  it("two workers competing for one order: one claims it and each mailbox is provisioned once", async () => {
    const order = await newOrder(alice);
    const providers = scriptedRegistry({ delayMs: 30 });

    const [r1, r2] = await Promise.all([runOnce("w1", providers), runOnce("w2", providers)]);

    const winners = [r1, r2].filter((r) => r !== null);
    expect(winners).toHaveLength(1);
    const winner = r1 ? "w1" : "w2";

    // Each mailbox was sent to the provider exactly once.
    expect(providers.GOOGLE.calls.sort()).toEqual([
      "mailbox01@example.com",
      "mailbox02@example.com",
      "mailbox03@example.com",
    ]);
    expect(providers.MICROSOFT.calls).toEqual([]);

    const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stored).toMatchObject({ status: "ACTIVE", claimedBy: winner, attempts: 1, lastError: null });

    const mailboxes = await prisma.mailbox.findMany({ where: { orderId: order.id } });
    expect(mailboxes.every((m) => m.status === "ACTIVE" && m.attempts === 1 && m.externalId)).toBe(true);

    expect(await auditTrail(order.id)).toEqual([
      "∅->PENDING by customer",
      `PENDING->PROVISIONING by worker:${winner}`,
      `PROVISIONING->ACTIVE by worker:${winner}`,
    ]);
  });

  it("a worker skips an order that another worker has locked (SKIP LOCKED, no waiting)", async () => {
    const order = await newOrder(alice);
    let release!: () => void;
    let markLocked!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const locked = new Promise<void>((r) => (markLocked = r));

    // Worker A locks the row inside an open transaction and holds it.
    const a = prisma.$transaction(
      async (tx) => {
        const id = await lockNextPendingOrderId(tx);
        markLocked();
        await held;
        return id;
      },
      { timeout: 10_000 },
    );
    await locked;

    // Worker B does not block and does not get the same order.
    const started = Date.now();
    expect(await claimNextOrder("wB")).toBeNull();
    expect(Date.now() - started).toBeLessThan(2000);

    release();
    expect(await a).toBe(order.id);
    // A committed no change, so the order is still claimable exactly once.
    expect((await claimNextOrder("wC"))?.id).toBe(order.id);
    expect(await claimNextOrder("wD")).toBeNull();
  });

  it("many workers draining many orders: every order claimed once, every mailbox provisioned once", async () => {
    const orders = await Promise.all([
      newOrder(alice, { domain: "a.com", mailboxCount: 4 }),
      newOrder(alice, { domain: "b.com", provider: "microsoft", mailboxCount: 2 }),
      newOrder(bob, { domain: "c.com", mailboxCount: 5 }),
      newOrder(bob, { domain: "d.com", provider: "microsoft", mailboxCount: 1 }),
      newOrder(alice, { domain: "e.com", mailboxCount: 3 }),
    ]);
    const providers = scriptedRegistry({ delayMs: 10 });

    const drain = async (id: string) => {
      while (await runOnce(id, providers));
    };
    await Promise.all(["w1", "w2", "w3", "w4"].map(drain));

    const allCalls = [...providers.GOOGLE.calls, ...providers.MICROSOFT.calls];
    expect(allCalls).toHaveLength(15);
    expect([...countBy(allCalls).values()].every((n) => n === 1)).toBe(true);

    for (const o of orders) {
      const claims = await prisma.auditEntry.count({
        where: { orderId: o.id, fromStatus: "PENDING", toStatus: "PROVISIONING" },
      });
      expect(claims).toBe(1);
    }
    expect(await prisma.order.count({ where: { status: "ACTIVE" } })).toBe(5);
    expect(await prisma.mailbox.count({ where: { attempts: { not: 1 } } })).toBe(0);
  });

  it("commits the claim and its audit entry before calling the provider", async () => {
    const order = await newOrder(alice, { mailboxCount: 1 });
    const seenDuringCall: unknown[] = [];
    const providers = scriptedRegistry({
      // Runs inside the provider call. It reads through the shared pool, outside any worker
      // transaction, so it sees only committed data.
      onCall: async () => {
        const o = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
        const claimAudits = await prisma.auditEntry.count({
          where: { orderId: order.id, toStatus: "PROVISIONING" },
        });
        seenDuringCall.push({ status: o.status, claimedBy: o.claimedBy, claimAudits });
      },
    });

    await runOnce("w1", providers);

    expect(seenDuringCall).toEqual([{ status: "PROVISIONING", claimedBy: "w1", claimAudits: 1 }]);
  });

  it("records each mailbox result and fails the order when any mailbox fails", async () => {
    const order = await newOrder(alice);
    const providers = scriptedRegistry();
    providers.GOOGLE.failing.add("mailbox02@example.com");

    const outcome = await runOnce("w1", providers);

    expect(outcome).toEqual({ orderId: order.id, status: "FAILED", provisioned: 2, failed: 1 });
    const mailboxes = await prisma.mailbox.findMany({
      where: { orderId: order.id },
      orderBy: { address: "asc" },
    });
    expect(mailboxes.map((m) => [m.address, m.status, m.attempts, m.error])).toEqual([
      ["mailbox01@example.com", "ACTIVE", 1, null],
      ["mailbox02@example.com", "FAILED", 1, "scripted failure for mailbox02@example.com"],
      ["mailbox03@example.com", "ACTIVE", 1, null],
    ]);
    const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stored.status).toBe("FAILED");
    expect(stored.lastError).toBe(
      "1 of 3 mailboxes failed. First: mailbox02@example.com: scripted failure for mailbox02@example.com",
    );
    expect(await auditTrail(order.id)).toEqual([
      "∅->PENDING by customer",
      "PENDING->PROVISIONING by worker:w1",
      "PROVISIONING->FAILED by worker:w1",
    ]);
  });

  it("retry keeps successful mailboxes and only re-provisions the failed ones", async () => {
    const order = await newOrder(alice);
    const providers = scriptedRegistry();
    providers.GOOGLE.failing.add("mailbox02@example.com");
    await runOnce("w1", providers);

    const before = await prisma.mailbox.findMany({ where: { orderId: order.id }, orderBy: { address: "asc" } });

    const retried = await retryOrder(admin, order.id);
    expect(retried.status).toBe("PENDING");
    const afterRetry = await prisma.mailbox.findMany({ where: { orderId: order.id }, orderBy: { address: "asc" } });
    expect(afterRetry.map((m) => m.status)).toEqual(["ACTIVE", "PENDING", "ACTIVE"]);

    providers.GOOGLE.failing.clear();
    providers.GOOGLE.calls.length = 0;
    const outcome = await runOnce("w2", providers);

    expect(outcome).toEqual({ orderId: order.id, status: "ACTIVE", provisioned: 1, failed: 0 });
    expect(providers.GOOGLE.calls).toEqual(["mailbox02@example.com"]);

    const after = await prisma.mailbox.findMany({ where: { orderId: order.id }, orderBy: { address: "asc" } });
    // The mailboxes that succeeded first time are untouched: same external id, timestamp and attempts.
    for (const i of [0, 2]) {
      expect(after[i]).toMatchObject({
        status: "ACTIVE",
        attempts: 1,
        externalId: before[i]?.externalId,
        provisionedAt: before[i]?.provisionedAt,
      });
    }
    expect(after[1]).toMatchObject({ status: "ACTIVE", attempts: 2, error: null });

    const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stored).toMatchObject({ status: "ACTIVE", attempts: 2, claimedBy: "w2", lastError: null });
    expect(await auditTrail(order.id)).toEqual([
      "∅->PENDING by customer",
      "PENDING->PROVISIONING by worker:w1",
      "PROVISIONING->FAILED by worker:w1",
      "FAILED->PENDING by admin",
      "PENDING->PROVISIONING by worker:w2",
      "PROVISIONING->ACTIVE by worker:w2",
    ]);
  });

  it("retry is admin-only, only from FAILED, and cannot happen twice concurrently", async () => {
    const order = await newOrder(alice);

    // PENDING cannot be retried.
    await expect(retryOrder(admin, order.id)).rejects.toBeInstanceOf(InvalidTransitionError);

    const providers = scriptedRegistry();
    providers.GOOGLE.failing.add("mailbox01@example.com");
    await runOnce("w1", providers);

    await expect(retryOrder(alice, order.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(retryOrder(admin, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(
      NotFoundError,
    );

    const results = await Promise.allSettled([retryOrder(admin, order.id), retryOrder(admin, order.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect(rejected?.status === "rejected" && rejected.reason).toBeInstanceOf(InvalidTransitionError);
    expect(
      await prisma.auditEntry.count({ where: { orderId: order.id, fromStatus: "FAILED", toStatus: "PENDING" } }),
    ).toBe(1);

    // ACTIVE cannot be retried.
    providers.GOOGLE.failing.clear();
    await runOnce("w2", providers);
    await expect(retryOrder(admin, order.id)).rejects.toBeInstanceOf(InvalidTransitionError);
  });

  it("a provider that throws fails that mailbox, not the worker", async () => {
    const order = await newOrder(alice, { mailboxCount: 2 });
    const providers = scriptedRegistry({ throwFor: new Set(["mailbox01@example.com"]) });

    const outcome = await runOnce("w1", providers);

    expect(outcome?.status).toBe("FAILED");
    const m1 = await prisma.mailbox.findFirstOrThrow({
      where: { orderId: order.id, address: "mailbox01@example.com" },
    });
    expect(m1).toMatchObject({ status: "FAILED", error: "network error for mailbox01@example.com" });
  });

  it("a worker that lost its claim cannot finish the order", async () => {
    const order = await newOrder(alice, { mailboxCount: 1 });
    const providers = scriptedRegistry({
      onCall: async () => {
        await prisma.order.update({ where: { id: order.id }, data: { claimedBy: "someone-else" } });
      },
    });

    await expect(runOnce("w1", providers)).rejects.toBeInstanceOf(LostClaimError);

    const stored = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(stored.status).toBe("PROVISIONING");
    expect(await auditTrail(order.id)).toEqual([
      "∅->PENDING by customer",
      "PENDING->PROVISIONING by worker:w1",
    ]);
  });

  it("two real worker processes (npm run worker -- --once) drain the queue without double processing", async () => {
    const orders = await Promise.all(
      ["p1.com", "p2.com", "p3.com", "p4.com", "p5.com", "p6.com"].map((domain, i) =>
        newOrder(i % 2 ? bob : alice, { domain, provider: i % 3 ? "google" : "microsoft", mailboxCount: 2 }),
      ),
    );
    const env = {
      ...process.env,
      PROVIDER_FAILURE_RATE: "0",
      PROVIDER_MIN_DELAY_MS: "20",
      PROVIDER_MAX_DELAY_MS: "40",
      WORKER_POLL_MS: "50",
    };

    const [p1, p2] = await Promise.all([
      run("npx", ["tsx", "src/worker/main.ts", "--once"], { env: { ...env, WORKER_ID: "proc-1" } }),
      run("npx", ["tsx", "src/worker/main.ts", "--once"], { env: { ...env, WORKER_ID: "proc-2" } }),
    ]);
    expect(p1.stdout + p2.stdout).toContain("stopped");

    expect(await prisma.order.count({ where: { status: "ACTIVE" } })).toBe(6);
    expect(await prisma.mailbox.count({ where: { status: "ACTIVE", attempts: 1 } })).toBe(12);
    for (const o of orders) {
      const claims = await prisma.auditEntry.findMany({
        where: { orderId: o.id, toStatus: "PROVISIONING" },
      });
      expect(claims).toHaveLength(1);
      expect(["worker:proc-1", "worker:proc-2"]).toContain(claims[0]?.actor);
    }
  }, 60_000);
});
