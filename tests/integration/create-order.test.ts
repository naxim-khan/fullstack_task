import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { Actor } from "@/domain/actor";
import { ForbiddenError, IdempotencyConflictError, ValidationError } from "@/domain/errors";
import { prisma } from "@/server/db";
import { createOrder } from "@/server/services/order-service";
import { databaseName } from "./test-db";

let alice: Actor;
let bob: Actor;
let admin: Actor;

const validInput = {
  idempotencyKey: "key-0001-abcdef",
  domain: "example.com",
  provider: "google",
  mailboxCount: 3,
};

async function counts() {
  const [orders, mailboxes, audits] = await Promise.all([
    prisma.order.count(),
    prisma.mailbox.count(),
    prisma.auditEntry.count(),
  ]);
  return { orders, mailboxes, audits };
}

/** Wraps the client so the test can count how many creation transactions actually started. */
function countingTransactions(client: PrismaClient) {
  const stats = { transactions: 0 };
  const db = new Proxy(client, {
    get(target, prop) {
      const value: unknown = Reflect.get(target, prop, target);
      if (prop === "$transaction" && typeof value === "function") {
        return (...args: unknown[]) => {
          stats.transactions++;
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      return typeof value === "function" ? (value as () => unknown).bind(target) : value;
    },
  });
  return { db, stats };
}

beforeEach(async () => {
  // Guard against the tests ever pointing at the dev database.
  const url = process.env.DATABASE_URL ?? "";
  expect(databaseName(url)).toMatch(/_test$/);

  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "sessions", "audit_entries", "mailboxes", "orders", "users" RESTART IDENTITY CASCADE',
  );
  const mk = (email: string, role: "ADMIN" | "CUSTOMER") =>
    prisma.user.create({ data: { email, name: email, role, passwordHash: "x" } });
  const [a, b, ad] = await Promise.all([
    mk("alice@test.local", "CUSTOMER"),
    mk("bob@test.local", "CUSTOMER"),
    mk("admin@test.local", "ADMIN"),
  ]);
  alice = { userId: a.id, role: a.role };
  bob = { userId: b.id, role: b.role };
  admin = { userId: ad.id, role: ad.role };
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("createOrder (PostgreSQL)", () => {
  it("creates a PENDING order, its mailboxes and one audit entry", async () => {
    const { order, created } = await createOrder(alice, validInput);

    expect(created).toBe(true);
    expect(order).toMatchObject({
      customerId: alice.userId,
      domain: "example.com",
      provider: "GOOGLE",
      mailboxCount: 3,
      status: "PENDING",
      attempts: 0,
    });

    const mailboxes = await prisma.mailbox.findMany({
      where: { orderId: order.id },
      orderBy: { address: "asc" },
    });
    expect(mailboxes.map((m) => [m.address, m.status])).toEqual([
      ["mailbox01@example.com", "PENDING"],
      ["mailbox02@example.com", "PENDING"],
      ["mailbox03@example.com", "PENDING"],
    ]);

    const audits = await prisma.auditEntry.findMany({ where: { orderId: order.id } });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      fromStatus: null,
      toStatus: "PENDING",
      actorUserId: alice.userId,
      actor: "customer",
    });
  });

  it("takes the customer from the caller and ignores a customerId in the form input", async () => {
    const { order } = await createOrder(alice, { ...validInput, customerId: bob.userId });
    expect(order.customerId).toBe(alice.userId);
    expect(await prisma.order.count({ where: { customerId: bob.userId } })).toBe(0);
  });

  it("two simultaneous identical requests return the same order with no duplicates", async () => {
    const { db, stats } = countingTransactions(prisma);

    const [r1, r2] = await Promise.all([
      createOrder(alice, validInput, db),
      createOrder(alice, validInput, db),
    ]);

    expect(r1.order.id).toBe(r2.order.id);
    expect([r1.created, r2.created].sort()).toEqual([false, true]);
    // Both requests passed the pre-check and opened a transaction, so this exercised the real
    // race. The loser's transaction was rolled back by the unique index.
    expect(stats.transactions).toBe(2);
    expect(await counts()).toEqual({ orders: 1, mailboxes: 3, audits: 1 });
  });

  it("ten simultaneous identical requests still produce exactly one order", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => createOrder(alice, validInput)),
    );

    expect(new Set(results.map((r) => r.order.id)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await counts()).toEqual({ orders: 1, mailboxes: 3, audits: 1 });
  });

  it("a sequential replay (also after normalization) returns the existing order", async () => {
    const first = await createOrder(alice, validInput);
    const again = await createOrder(alice, {
      ...validInput,
      domain: "  Example.COM ",
      provider: "Google",
      mailboxCount: "3",
    });

    expect(again.created).toBe(false);
    expect(again.order.id).toBe(first.order.id);
    expect(await counts()).toEqual({ orders: 1, mailboxes: 3, audits: 1 });
  });

  it.each([
    ["mailboxCount", { mailboxCount: 4 }],
    ["domain", { domain: "other.com" }],
    ["provider", { provider: "microsoft" }],
  ])("rejects a reused key when %s changes", async (_field, change) => {
    const first = await createOrder(alice, validInput);

    const err = await createOrder(alice, { ...validInput, ...change }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(IdempotencyConflictError);
    expect((err as IdempotencyConflictError).existingOrderId).toBe(first.order.id);
    expect(await counts()).toEqual({ orders: 1, mailboxes: 3, audits: 1 });
  });

  it("simultaneous requests with the same key but different payloads: one wins, one conflicts", async () => {
    const results = await Promise.allSettled([
      createOrder(alice, validInput),
      createOrder(alice, { ...validInput, mailboxCount: 5 }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(IdempotencyConflictError);
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.auditEntry.count()).toBe(1);
  });

  it("two customers can use the same key independently", async () => {
    const [a, b] = await Promise.all([
      createOrder(alice, validInput),
      createOrder(bob, { ...validInput, mailboxCount: 2 }),
    ]);

    expect(a.created).toBe(true);
    expect(b.created).toBe(true);
    expect(a.order.id).not.toBe(b.order.id);
    expect(a.order.customerId).toBe(alice.userId);
    expect(b.order.customerId).toBe(bob.userId);
    expect(await prisma.mailbox.count({ where: { orderId: a.order.id } })).toBe(3);
    expect(await prisma.mailbox.count({ where: { orderId: b.order.id } })).toBe(2);
    expect(await counts()).toEqual({ orders: 2, mailboxes: 5, audits: 2 });
  });

  it.each([
    ["empty domain", { domain: "" }, "domain"],
    ["domain without a dot", { domain: "localhost" }, "domain"],
    ["domain with a scheme", { domain: "https://example.com" }, "domain"],
    ["label starting with a hyphen", { domain: "-bad.example.com" }, "domain"],
    ["unknown provider", { provider: "yahoo" }, "provider"],
    ["mailboxCount 0", { mailboxCount: 0 }, "mailboxCount"],
    ["mailboxCount 51", { mailboxCount: 51 }, "mailboxCount"],
    ["fractional mailboxCount", { mailboxCount: 2.5 }, "mailboxCount"],
    ["non-numeric mailboxCount", { mailboxCount: "abc" }, "mailboxCount"],
    ["short idempotency key", { idempotencyKey: "abc" }, "idempotencyKey"],
  ])("rejects %s without writing anything", async (_label, change, path) => {
    const err = await createOrder(alice, { ...validInput, ...change }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).issues.map((i) => i.path)).toContain(path);
    expect(await counts()).toEqual({ orders: 0, mailboxes: 0, audits: 0 });
  });

  describe("mailboxCount type regressions", () => {
    it.each([
      ["boolean true", true],
      ["array [1]", [1]],
    ])("rejects %s without creating an order, mailboxes or an audit entry", async (_label, value) => {
      const err = await createOrder(alice, { ...validInput, mailboxCount: value }).catch(
        (e: unknown) => e,
      );

      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).issues.map((i) => i.path)).toContain("mailboxCount");
      expect(await counts()).toEqual({ orders: 0, mailboxes: 0, audits: 0 });
    });

    it('accepts the form string "1" and creates one mailbox', async () => {
      const { order, created } = await createOrder(alice, { ...validInput, mailboxCount: "1" });

      expect(created).toBe(true);
      expect(order.mailboxCount).toBe(1);
      expect(await counts()).toEqual({ orders: 1, mailboxes: 1, audits: 1 });
    });
  });

  it("accepts the boundary mailbox counts 1 and 50", async () => {
    const one = await createOrder(alice, { ...validInput, idempotencyKey: "key-min-0001", mailboxCount: 1 });
    const fifty = await createOrder(alice, { ...validInput, idempotencyKey: "key-max-0050", mailboxCount: 50 });
    expect(one.order.mailboxCount).toBe(1);
    expect(fifty.order.mailboxCount).toBe(50);
    expect(await prisma.mailbox.count()).toBe(51);
  });

  it.each(["mailboxes", "audit_entries"])(
    "rolls back the whole order when the %s insert fails (one transaction)",
    async (table) => {
      // A temporary trigger makes that insert fail inside the transaction.
      await prisma.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION test_fail_insert() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'forced failure for test'; END $$ LANGUAGE plpgsql`);
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER test_fail_insert BEFORE INSERT ON "${table}" FOR EACH ROW EXECUTE FUNCTION test_fail_insert()`,
      );
      try {
        await expect(createOrder(alice, validInput)).rejects.toThrow(/forced failure for test/);
      } finally {
        await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS test_fail_insert ON "${table}"`);
        await prisma.$executeRawUnsafe("DROP FUNCTION IF EXISTS test_fail_insert()");
      }
      expect(await counts()).toEqual({ orders: 0, mailboxes: 0, audits: 0 });

      // The key is still usable once the failure is gone.
      const retry = await createOrder(alice, validInput);
      expect(retry.created).toBe(true);
      expect(await counts()).toEqual({ orders: 1, mailboxes: 3, audits: 1 });
    },
  );

  it("does not let an admin create orders", async () => {
    await expect(createOrder(admin, validInput)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await counts()).toEqual({ orders: 0, mailboxes: 0, audits: 0 });
  });
});
