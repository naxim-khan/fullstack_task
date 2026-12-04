import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/domain/actor";
import { ValidationError } from "@/domain/errors";
import { ORDERS_PAGE_SIZE } from "@/domain/order/order-list";
import { prisma } from "@/server/db";
import { createOrder, listOrders, type OrderListItem } from "@/server/services/order-service";
import { resetDatabase } from "./helpers";

let alice: Actor;
let bob: Actor;
let admin: Actor;

beforeEach(async () => {
  ({ alice, bob, admin } = await resetDatabase());
});

async function createOrders(actor: Actor, prefix: string, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const { order } = await createOrder(actor, {
      idempotencyKey: `${prefix}-key-${String(i).padStart(4, "0")}`,
      domain: `${prefix}${i}.example.com`,
      provider: i % 2 ? "google" : "microsoft",
      mailboxCount: 1,
    });
    ids.push(order.id);
  }
  return ids;
}

/** Follows nextCursor to the end. Returns every page. */
async function allPages(actor: Actor): Promise<OrderListItem[][]> {
  const pages: OrderListItem[][] = [];
  let cursor: string | undefined;
  for (let guard = 0; guard < 20; guard++) {
    const page = await listOrders(actor, cursor === undefined ? {} : { cursor });
    pages.push(page.orders);
    if (!page.nextCursor) return pages;
    cursor = page.nextCursor;
  }
  throw new Error("pagination did not terminate");
}

/** The order the list must use: created_at DESC, then id DESC. */
const expectedOrder = (rows: Pick<OrderListItem, "id" | "createdAt">[]) =>
  [...rows]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
    .map((r) => r.id);

describe("listOrders: scoping", () => {
  it("a customer sees only their own orders, never another customer's", async () => {
    const aliceIds = await createOrders(alice, "alice", 3);
    const bobIds = await createOrders(bob, "bob", 2);

    const forAlice = await listOrders(alice, {});
    expect(forAlice.orders.map((o) => o.id).sort()).toEqual([...aliceIds].sort());
    expect(forAlice.orders.every((o) => o.customerEmail === "alice@test.local")).toBe(true);

    const forBob = await listOrders(bob, {});
    expect(forBob.orders.map((o) => o.id).sort()).toEqual([...bobIds].sort());
  });

  it("a cursor taken from another customer's list does not widen the scope", async () => {
    await createOrders(alice, "alice", 2);
    const bobIds = await createOrders(bob, "bob", ORDERS_PAGE_SIZE + 3);

    const bobFirst = await listOrders(bob, {});
    expect(bobFirst.nextCursor).not.toBeNull();

    const aliceWithBobsCursor = await listOrders(alice, { cursor: bobFirst.nextCursor });
    expect(aliceWithBobsCursor.orders.every((o) => o.customerEmail === "alice@test.local")).toBe(true);
    expect(aliceWithBobsCursor.orders.some((o) => bobIds.includes(o.id))).toBe(false);
  });

  it("an admin sees every customer's orders", async () => {
    await createOrders(alice, "alice", 2);
    await createOrders(bob, "bob", 2);
    expect((await listOrders(admin, {})).orders).toHaveLength(4);
  });
});

describe("listOrders: keyset pagination", () => {
  it("pages of 20, newest first, with nextCursor null on the last page", async () => {
    await createOrders(alice, "alice", 25);

    const pages = await allPages(alice);
    expect(pages.map((p) => p.length)).toEqual([20, 5]);
    const listed = pages.flat();
    expect(listed.map((o) => o.id)).toEqual(expectedOrder(listed));
  });

  it("orders with identical timestamps: every order exactly once, ordered by id DESC", async () => {
    const ids = await createOrders(alice, "alice", 45);
    await prisma.order.updateMany({
      where: { id: { in: ids } },
      data: { createdAt: new Date("2026-12-04T08:00:00.000Z") },
    });

    const pages = await allPages(alice);
    expect(pages.map((p) => p.length)).toEqual([20, 20, 5]);

    const listed = pages.flat().map((o) => o.id);
    expect(new Set(listed).size).toBe(45); // no duplicates
    expect([...listed].sort()).toEqual([...ids].sort()); // none skipped
    expect(listed).toEqual([...ids].sort().reverse()); // id DESC breaks the tie
  });

  it("a page boundary inside a run of equal timestamps neither skips nor repeats", async () => {
    // 10 newer orders, then 30 sharing one timestamp: page 1 ends 10 rows into the tied run.
    const tied = await createOrders(alice, "tied", 30);
    const newer = await createOrders(alice, "newer", 10);
    await prisma.order.updateMany({ where: { id: { in: tied } }, data: { createdAt: new Date("2026-12-04T08:00:00.000Z") } });
    await prisma.order.updateMany({ where: { id: { in: newer } }, data: { createdAt: new Date("2026-12-04T09:00:00.000Z") } });

    const pages = await allPages(alice);
    expect(pages.map((p) => p.length)).toEqual([20, 20]);
    const listed = pages.flat();
    expect(new Set(listed.map((o) => o.id)).size).toBe(40);
    expect(listed.map((o) => o.id)).toEqual(expectedOrder(listed));
    expect(listed.slice(0, 10).every((o) => newer.includes(o.id))).toBe(true);
  });

  it("empty list: no orders and no cursor", async () => {
    expect(await listOrders(alice, {})).toEqual({ orders: [], nextCursor: null, prevCursor: null, filters: {} });
  });

  it("rejects a malformed or tampered cursor", async () => {
    await expect(listOrders(alice, { cursor: "garbage!" })).rejects.toBeInstanceOf(ValidationError);
    const tampered = Buffer.from(JSON.stringify({ c: "2026-12-04T08:00:00.000Z", i: "' OR 1=1 --" })).toString("base64url");
    await expect(listOrders(alice, { cursor: tampered })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("order list indexes", () => {
  it("PostgreSQL uses the (customer_id, created_at DESC, id DESC) index for a cursor page", async () => {
    // Realistic shape: many orders overall, one customer owning a small share (1% here). Then
    // walking the global time index and filtering by customer is clearly worse than the
    // per-customer index.
    // Neither filter alone is selective (half the orders are FAILED; 4% are Google), so only the
    // combined index avoids reading and discarding rows. With a rare status, PostgreSQL would
    // rightly pick (status, created_at, id) instead.
    await prisma.$executeRawUnsafe(`
      INSERT INTO orders (id, customer_id, idempotency_key, domain, provider, mailbox_count, status, created_at, updated_at)
      SELECT gen_random_uuid(), (CASE WHEN g % 100 = 0 THEN $1 ELSE $2 END)::uuid, 'bulk-' || g, 'bulk' || g || '.example.com',
             'GOOGLE', 1, 'PENDING', timestamp '2026-01-01' + g * interval '1 second', now()
      FROM generate_series(1, 20000) AS g`, alice.userId, bob.userId);
    await prisma.$executeRawUnsafe("ANALYZE orders");

    const plan = await prisma.$queryRawUnsafe<{ "QUERY PLAN": string }[]>(
      `EXPLAIN SELECT id FROM orders
       WHERE customer_id = $1::uuid
         AND created_at <= $2::timestamp
         AND (created_at < $2::timestamp OR (created_at = $2::timestamp AND id < $3::uuid))
       ORDER BY created_at DESC, id DESC LIMIT 21`,
      alice.userId, "2026-01-01 04:00:00", "00000000-0000-0000-0000-000000000000",
    );
    const text = plan.map((r) => r["QUERY PLAN"]).join("\n");
    expect(text).toContain("orders_customer_id_created_at_id_idx");
    expect(text).not.toMatch(/Seq Scan|Sort/);

    const adminPlan = await prisma.$queryRawUnsafe<{ "QUERY PLAN": string }[]>(
      "EXPLAIN SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 21",
    );
    expect(adminPlan.map((r) => r["QUERY PLAN"]).join("\n")).toContain("orders_created_at_id_idx");
  });
});

describe("listOrders: filters and two-way paging", () => {
  /** 120 orders over every status × provider combination; many share one timestamp. */
  async function seedMixed(): Promise<void> {
    const others = ["PENDING", "PROVISIONING", "ACTIVE"] as const;
    const providers = ["GOOGLE", "MICROSOFT"] as const;
    await prisma.order.createMany({
      data: Array.from({ length: 120 }, (_, i) => ({
        customerId: i % 3 === 0 ? bob.userId : alice.userId,
        idempotencyKey: `mixed-${i}`,
        domain: `mixed${i}.example.com`,
        provider: providers[i % 2]!,
        // Half of each provider's orders are FAILED (30 each), the rest spread over the others.
        status: i % 4 < 2 ? "FAILED" : others[Math.floor(i / 4) % 3]!,
        mailboxCount: 1,
        // Groups of 10 share a timestamp, so page boundaries fall inside ties.
        createdAt: new Date(Date.UTC(2026, 11, 4, 8, Math.floor(i / 10))),
      })),
    });
  }

  async function walk(actor: Actor, query: Record<string, string>) {
    const pages: OrderListItem[][] = [];
    const cursors: (string | null)[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 20; guard++) {
      const page = await listOrders(actor, { ...query, ...(cursor && { cursor }) });
      pages.push(page.orders);
      cursors.push(page.prevCursor);
      if (!page.nextCursor) return { pages, prevCursors: cursors };
      cursor = page.nextCursor;
    }
    throw new Error("did not terminate");
  }

  it("status + provider combine (AND) across pages: exactly the matching rows, once each, in order", async () => {
    await seedMixed();
    const expected = await prisma.order.findMany({
      where: { status: "FAILED", provider: "GOOGLE" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    expect(expected.length).toBe(30); // spans two pages

    const { pages } = await walk(admin, { status: "failed", provider: "google" });
    expect(pages.map((p) => p.length)).toEqual([20, 10]);
    const listed = pages.flat();
    expect(listed.every((o) => o.status === "FAILED" && o.provider === "GOOGLE")).toBe(true);
    expect(listed.map((o) => o.id)).toEqual(expected.map((o) => o.id));
  });

  it("each filter alone, and a customer's filtered list stays scoped to them", async () => {
    await seedMixed();
    const byStatus = (await walk(admin, { status: "active" })).pages.flat();
    expect(byStatus).toHaveLength(await prisma.order.count({ where: { status: "ACTIVE" } }));
    expect(byStatus.length).toBeGreaterThan(0);
    expect(byStatus.every((o) => o.status === "ACTIVE")).toBe(true);

    const byProvider = (await walk(admin, { provider: "microsoft" })).pages.flat();
    expect(byProvider).toHaveLength(60);
    expect(byProvider.every((o) => o.provider === "MICROSOFT")).toBe(true);

    const bobsFailed = (await walk(bob, { status: "failed" })).pages.flat();
    expect(bobsFailed.length).toBeGreaterThan(0);
    expect(bobsFailed.every((o) => o.customerEmail === "bob@test.local" && o.status === "FAILED")).toBe(true);
  });

  it("Previous returns exactly the page before, with filters, through tied timestamps", async () => {
    await seedMixed();
    const query = { provider: "google" }; // 60 rows → pages of 20/20/20
    const p1 = await listOrders(admin, query);
    expect(p1.prevCursor).toBeNull();
    const p2 = await listOrders(admin, { ...query, cursor: p1.nextCursor! });
    const p3 = await listOrders(admin, { ...query, cursor: p2.nextCursor! });
    expect(p3.nextCursor).toBeNull();

    const back2 = await listOrders(admin, { ...query, cursor: p3.prevCursor! });
    expect(back2.orders.map((o) => o.id)).toEqual(p2.orders.map((o) => o.id));
    const back1 = await listOrders(admin, { ...query, cursor: back2.prevCursor! });
    expect(back1.orders.map((o) => o.id)).toEqual(p1.orders.map((o) => o.id));
    expect(back1.prevCursor).toBeNull(); // back at the newest page
    expect(back1.nextCursor).not.toBeNull();
  });

  it("filters are validated: unknown values are a ValidationError", async () => {
    await expect(listOrders(admin, { status: "deleted" })).rejects.toBeInstanceOf(ValidationError);
    await expect(listOrders(admin, { provider: "yahoo" })).rejects.toBeInstanceOf(ValidationError);
  });

  it("PostgreSQL uses the (provider, status, created_at DESC, id DESC) index for combined filters", async () => {
    // Neither filter alone is selective (half the orders are FAILED; 4% are Google), so only the
    // combined index avoids reading and discarding rows. With a rare status, PostgreSQL would
    // rightly pick (status, created_at, id) instead.
    await prisma.$executeRawUnsafe(`
      INSERT INTO orders (id, customer_id, idempotency_key, domain, provider, mailbox_count, status, created_at, updated_at)
      SELECT gen_random_uuid(), $1::uuid, 'bulk-' || g, 'bulk' || g || '.example.com',
             (CASE WHEN g % 50 < 2 THEN 'GOOGLE' ELSE 'MICROSOFT' END)::"Provider", 1,
             (CASE WHEN g % 2 = 0 THEN 'FAILED' ELSE 'ACTIVE' END)::"OrderStatus",
             timestamp '2026-01-01' + g * interval '1 second', now()
      FROM generate_series(1, 20000) AS g`, alice.userId);
    await prisma.$executeRawUnsafe("ANALYZE orders");

    const plan = await prisma.$queryRawUnsafe<{ "QUERY PLAN": string }[]>(
      `EXPLAIN SELECT id FROM orders WHERE provider = 'GOOGLE' AND status = 'FAILED'
         AND created_at <= $1::timestamp AND (created_at < $1::timestamp OR (created_at = $1::timestamp AND id < $2::uuid))
       ORDER BY created_at DESC, id DESC LIMIT 21`,
      "2026-01-01 05:00:00", "00000000-0000-0000-0000-000000000000",
    );
    const text = plan.map((r) => r["QUERY PLAN"]).join("\n");
    expect(text).toContain("orders_provider_status_created_at_id_idx");
    expect(text).not.toMatch(/Seq Scan|Sort/);
  });
});
