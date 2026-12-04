import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/domain/actor";
import { NotFoundError } from "@/domain/errors";
import { prisma } from "@/server/db";
import { submitRetryOrder } from "@/server/forms/retry-order-form";
import { createOrder, getOrderDetail } from "@/server/services/order-service";
import { resetDatabase } from "./helpers";

let alice: Actor;
let bob: Actor;
let admin: Actor;
const asUser = (actor: Actor) => ({ id: actor.userId, role: actor.role });
const retryForm = (orderId: string) => {
  const data = new FormData();
  data.set("orderId", orderId);
  return data;
};

async function aliceOrder(status?: "FAILED" | "ACTIVE") {
  const { order } = await createOrder(alice, {
    idempotencyKey: `detail-${Math.random().toString(36).slice(2, 12)}`,
    domain: "alice-detail.example.com",
    provider: "microsoft",
    mailboxCount: 3,
  });
  if (status === "FAILED") {
    // As the worker leaves it: claimed, then failed, each step audited.
    await prisma.order.update({ where: { id: order.id }, data: { status: "FAILED", lastError: "provider timeout" } });
    const created = (await prisma.auditEntry.findFirstOrThrow({ where: { orderId: order.id } })).createdAt.getTime();
    await prisma.auditEntry.createMany({
      data: [
        // Separate timestamps, as separate worker transactions would write them.
        { orderId: order.id, fromStatus: "PENDING", toStatus: "PROVISIONING", actor: "worker:w-1", createdAt: new Date(created + 1) },
        { orderId: order.id, fromStatus: "PROVISIONING", toStatus: "FAILED", actor: "worker:w-1", reason: "1 mailbox failed", createdAt: new Date(created + 2) },
      ],
    });
    await prisma.mailbox.updateMany({ where: { orderId: order.id, address: { startsWith: "mailbox01" } }, data: { status: "ACTIVE", attempts: 1, externalId: "ext-1", provisionedAt: new Date() } });
    await prisma.mailbox.updateMany({ where: { orderId: order.id, address: { startsWith: "mailbox02" } }, data: { status: "FAILED", attempts: 1, error: "provider timeout" } });
  }
  return order.id;
}

beforeEach(async () => {
  ({ alice, bob, admin } = await resetDatabase());
});

describe("getOrderDetail: who can open an order", () => {
  it("the owner sees the order, every mailbox and the audit history", async () => {
    const id = await aliceOrder("FAILED");
    const detail = await getOrderDetail(alice, id);

    expect(detail).toMatchObject({ id, status: "FAILED", lastError: "provider timeout", customerEmail: "alice@test.local" });
    expect(detail.mailboxes.map((m) => `${m.address}:${m.status}`)).toEqual([
      "mailbox01@alice-detail.example.com:ACTIVE",
      "mailbox02@alice-detail.example.com:FAILED",
      "mailbox03@alice-detail.example.com:PENDING",
    ]);
    expect(detail.auditEntries.map((e) => `${e.fromStatus ?? "∅"}→${e.toStatus}`)).toEqual([
      "∅→PENDING",
      "PENDING→PROVISIONING",
      "PROVISIONING→FAILED",
    ]);
    expect(detail.auditEntries[0]?.actorEmail).toBe("alice@test.local");
  });

  it("another customer gets NotFound, the same as a missing order (no existence leak)", async () => {
    const id = await aliceOrder();
    await expect(getOrderDetail(bob, id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getOrderDetail(bob, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("admins can open any order", async () => {
    const id = await aliceOrder();
    expect((await getOrderDetail(admin, id)).customerEmail).toBe("alice@test.local");
  });

  it.each(["not-a-uuid", "", "1 OR 1=1", undefined, ["a"]])("a malformed id (%j) is NotFound, never a SQL error", async (raw) => {
    await expect(getOrderDetail(admin, raw)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("audit history is chronological, with ties broken by id", async () => {
    const id = await aliceOrder();
    const same = new Date("2026-12-04T09:00:00.000Z");
    await prisma.auditEntry.createMany({
      data: Array.from({ length: 5 }, (_, i) => ({ orderId: id, fromStatus: "PENDING" as const, toStatus: "PENDING" as const, actor: `t:${i}`, createdAt: same })),
    });
    const entries = (await getOrderDetail(alice, id)).auditEntries;
    const sorted = [...entries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));
    expect(entries.map((e) => e.id)).toEqual(sorted.map((e) => e.id));
  });
});

describe("admin retry through the retry form", () => {
  it("admin on a FAILED order: PENDING, and the new audit entry shows in the detail", async () => {
    const id = await aliceOrder("FAILED");
    const result = await submitRetryOrder(asUser(admin), retryForm(id));
    expect(result).toEqual({ ok: true, orderId: id });

    const detail = await getOrderDetail(admin, id);
    expect(detail.status).toBe("PENDING");
    expect(detail.auditEntries.at(-1)).toMatchObject({
      fromStatus: "FAILED",
      toStatus: "PENDING",
      actor: "admin",
      actorEmail: "admin@test.local",
      reason: "Retry requested by admin",
    });
    // Successful mailboxes are kept; only failed ones are queued again.
    expect(detail.mailboxes.map((m) => m.status)).toEqual(["ACTIVE", "PENDING", "PENDING"]);
  });

  it("a customer is refused, even for their own failed order; nothing changes", async () => {
    const id = await aliceOrder("FAILED");
    const before = await prisma.auditEntry.count({ where: { orderId: id } });

    const result = await submitRetryOrder(asUser(alice), retryForm(id));
    expect(!result.ok && result.state.error).toMatch(/Only admins/);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe("FAILED");
    expect(await prisma.auditEntry.count({ where: { orderId: id } })).toBe(before);
  });

  it.each(["PENDING", "PROVISIONING", "ACTIVE"] as const)("a %s order cannot be retried; no audit entry", async (status) => {
    const id = await aliceOrder();
    await prisma.order.update({ where: { id }, data: { status } });
    const before = await prisma.auditEntry.count({ where: { orderId: id } });

    const result = await submitRetryOrder(asUser(admin), retryForm(id));
    expect(!result.ok && result.state.error).toMatch(/Only failed orders/);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe(status);
    expect(await prisma.auditEntry.count({ where: { orderId: id } })).toBe(before);
  });

  it("a second retry of the same order is refused (the first moved it to PENDING)", async () => {
    const id = await aliceOrder("FAILED");
    expect((await submitRetryOrder(asUser(admin), retryForm(id))).ok).toBe(true);
    const again = await submitRetryOrder(asUser(admin), retryForm(id), 1);
    expect(again).toMatchObject({ ok: false, state: { attempt: 2 } });
    expect(await prisma.auditEntry.count({ where: { orderId: id, toStatus: "PENDING", fromStatus: "FAILED" } })).toBe(1);
  });

  it("signed out, unknown or malformed ids: refused without touching the database", async () => {
    const id = await aliceOrder("FAILED");
    expect(!(await submitRetryOrder(null, retryForm(id))).ok).toBe(true);
    const missing = await submitRetryOrder(asUser(admin), retryForm("00000000-0000-0000-0000-000000000000"));
    expect(!missing.ok && missing.state.error).toMatch(/no longer exists/);
    const malformed = await submitRetryOrder(asUser(admin), retryForm("'; DROP TABLE orders; --"));
    expect(!malformed.ok && malformed.state.error).toMatch(/no longer exists/);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe("FAILED");
  });
});
