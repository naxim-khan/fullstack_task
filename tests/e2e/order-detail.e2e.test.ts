import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { prisma } from "@/server/db";
import { hashSessionToken } from "@/server/services/auth-service";

// Order detail, admin filters and admin retry over HTTP against the production build.
const baseUrl = inject("baseUrl");
const COOKIE = "mom_session";
const tokens: string[] = [];

const ALICE = { email: "alice@example.com", password: "customer123" };
const BOB = { email: "bob@example.com", password: "customer123" };
const ADMIN = { email: "admin@example.com", password: "admin123" };

async function signIn({ email, password }: { email: string; password: string }): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: baseUrl },
    body: new URLSearchParams({ email, password }),
  });
  const pair = res.headers.getSetCookie().find((c) => c.startsWith(`${COOKIE}=`))!.split(";")[0]!;
  tokens.push(pair.slice(COOKIE.length + 1));
  return pair;
}

const get = (path: string, cookie?: string) =>
  fetch(`${baseUrl}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });

function postRetry(id: string, cookie?: string, origin: string | null = baseUrl) {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  return fetch(`${baseUrl}/api/orders/${encodeURIComponent(id)}/retry`, { method: "POST", redirect: "manual", headers });
}

let alice: string;
let bob: string;
let admin: string;
let aliceUserId: string;

/** An order of alice's in the given status, with mailboxes and an audit trail like the worker leaves. */
async function seedOrder(status: "PENDING" | "ACTIVE" | "FAILED", domain: string): Promise<string> {
  const order = await prisma.order.create({
    data: {
      customerId: aliceUserId,
      idempotencyKey: `e2e-detail-${domain}`,
      domain,
      provider: "MICROSOFT",
      mailboxCount: 2,
      status,
      lastError: status === "FAILED" ? "provider timeout" : null,
      mailboxes: {
        create: [
          { address: `mailbox01@${domain}`, status: status === "PENDING" ? "PENDING" : "ACTIVE", attempts: 1 },
          { address: `mailbox02@${domain}`, status: status === "FAILED" ? "FAILED" : "PENDING", error: status === "FAILED" ? "provider timeout" : null },
        ],
      },
      auditEntries: { create: [{ fromStatus: null, toStatus: "PENDING", actor: "customer", actorUserId: aliceUserId, createdAt: new Date(Date.now() - 2_000) }] },
    },
  });
  if (status !== "PENDING") {
    await prisma.auditEntry.createMany({
      data: [
        { orderId: order.id, fromStatus: "PENDING", toStatus: "PROVISIONING", actor: "worker:e2e", createdAt: new Date(Date.now() - 1_500) },
        { orderId: order.id, fromStatus: "PROVISIONING", toStatus: status, actor: "worker:e2e", reason: status === "FAILED" ? "1 mailbox failed" : null, createdAt: new Date(Date.now() - 1_000) },
      ],
    });
  }
  return order.id;
}

let failedId: string;
let activeId: string;

beforeAll(async () => {
  [alice, bob, admin] = await Promise.all([signIn(ALICE), signIn(BOB), signIn(ADMIN)]);
  aliceUserId = (await prisma.user.findUniqueOrThrow({ where: { email: ALICE.email } })).id;
  failedId = await seedOrder("FAILED", "e2e-failed.example.com");
  activeId = await seedOrder("ACTIVE", "e2e-active.example.com");
});

afterAll(async () => {
  const ids = (await prisma.order.findMany({ where: { idempotencyKey: { startsWith: "e2e-" } }, select: { id: true } })).map((o) => o.id);
  await prisma.auditEntry.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.mailbox.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.order.deleteMany({ where: { id: { in: ids } } });
  await prisma.session.deleteMany({ where: { tokenHash: { in: tokens.map(hashSessionToken) } } });
  await prisma.$disconnect();
});

describe("order detail by direct URL", () => {
  it("the owner sees mailboxes and the audit history", async () => {
    const res = await get(`/orders/${activeId}`, alice);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("e2e-active.example.com");
    expect(html).toContain("mailbox01@e2e-active.example.com");
    expect(html).toContain("mailbox02@e2e-active.example.com");
    expect(html).toContain("History");
    // Chronological: the creation entry comes before the worker's entries.
    expect(html.indexOf("Created as")).toBeGreaterThan(-1);
    expect(html.indexOf("Created as")).toBeLessThan(html.indexOf("Worker"));
  });

  it("another customer gets the not-found page with none of the order's data", async () => {
    const html = await (await get(`/orders/${failedId}`, bob)).text();
    expect(html).toContain("Order not found");
    expect(html).not.toContain("e2e-failed.example.com");
    expect(html).not.toContain("provider timeout");
  });

  it("an unknown or malformed id gets the same not-found page", async () => {
    for (const id of ["00000000-0000-0000-0000-000000000000", "not-a-uuid"]) {
      expect(await (await get(`/orders/${id}`, alice)).text()).toContain("Order not found");
    }
  });

  it("signed out: redirected to sign in", async () => {
    const res = await get(`/orders/${activeId}`);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/login$/);
  });

  it("admins open any order and see the customer", async () => {
    const html = await (await get(`/orders/${activeId}`, admin)).text();
    expect(html).toContain("e2e-active.example.com");
    expect(html).toContain(ALICE.email);
  });

  it("list rows link to the detail page", async () => {
    expect(await (await get("/orders", alice)).text()).toContain(`href="/orders/${activeId}"`);
  });

  it("the retry button shows only for admins on FAILED orders", async () => {
    const button = /<button\b[^>]*>[^<]*Retry order/;
    expect(await (await get(`/orders/${failedId}`, admin)).text()).toMatch(button);
    expect(await (await get(`/orders/${failedId}`, alice)).text()).not.toMatch(button);
    expect(await (await get(`/orders/${activeId}`, admin)).text()).not.toMatch(button);
  });
});

describe("admin filters over HTTP", () => {
  it("status + provider combine across pages; next links keep the filters", async () => {
    const stamp = new Date("2020-02-02T00:00:00.000Z"); // tied timestamps, older than other test data
    const rows = await prisma.order.createManyAndReturn({
      data: Array.from({ length: 100 }, (_, i) => ({
        customerId: aliceUserId,
        idempotencyKey: `e2e-filter-${i}`,
        domain: `filter${i}.example.com`,
        provider: i % 2 === 0 ? ("GOOGLE" as const) : ("MICROSOFT" as const),
        status: i % 4 < 2 ? ("FAILED" as const) : ("ACTIVE" as const),
        mailboxCount: 1,
        createdAt: stamp,
      })),
      select: { id: true, provider: true, status: true },
    });
    const expected = rows.filter((r) => r.provider === "GOOGLE" && r.status === "FAILED").map((r) => r.id);

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const qs = `status=failed&provider=google${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
      const res = await get(`/api/orders?${qs}`, admin);
      expect(res.status).toBe(200);
      const page = (await res.json()) as {
        orders: { id: string; status: string; provider: string; createdAt: string }[];
        nextCursor: string | null;
        filters: unknown;
      };
      expect(page.filters).toEqual({ status: "FAILED", provider: "GOOGLE" });
      expect(page.orders.every((o) => o.status === "FAILED" && o.provider === "GOOGLE")).toBe(true);
      seen.push(...page.orders.filter((o) => o.createdAt === stamp.toISOString()).map((o) => o.id));
      cursor = page.nextCursor;
      pages++;
    } while (cursor && pages < 20);

    expect(seen).toEqual([...expected].sort().reverse());
    expect(new Set(seen).size).toBe(expected.length);

    // The HTML page: pagination links carry both filters.
    const html = await (await get("/orders?status=failed&provider=google", admin)).text();
    expect(expected.length).toBeGreaterThan(20); // spans pages
    const nextHref = html.match(/<a\b[^>]*rel="next"[^>]*>/)?.[0];
    expect(nextHref).toBeDefined();
    expect(nextHref).toMatch(/status=failed/);
    expect(nextHref).toMatch(/provider=google/);
    expect(nextHref).toMatch(/cursor=/);
  });

  it("an unknown filter value is a 400 from the API and an error state on the page", async () => {
    const api = await get("/api/orders?status=deleted", admin);
    expect(api.status).toBe(400);
    expect((await api.json()).error.code).toBe("VALIDATION_FAILED");
    const html = await (await get("/orders?provider=yahoo", admin)).text();
    expect(html).toContain("This link is invalid");
  });
});

describe("admin retry over HTTP", () => {
  it("customers are refused (403), even for their own failed order; nothing changes", async () => {
    const res = await postRetry(failedId, alice);
    expect(res.status).toBe(403);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: failedId } })).status).toBe("FAILED");
  });

  it("signed out is 401; cross-site is 403", async () => {
    expect((await postRetry(failedId)).status).toBe(401);
    expect((await postRetry(failedId, admin, "https://evil.example")).status).toBe(403);
  });

  it("a non-failed order is a 409 INVALID_TRANSITION; unknown ids are 404", async () => {
    const res = await postRetry(activeId, admin);
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("INVALID_TRANSITION");
    expect((await postRetry("00000000-0000-0000-0000-000000000000", admin)).status).toBe(404);
    expect((await postRetry("not-a-uuid", admin)).status).toBe(404);
  });

  it("admin retry: PENDING, and the detail page shows the new status and audit entry", async () => {
    const res = await postRetry(failedId, admin);
    expect(res.status).toBe(200);
    expect((await res.json()).order.status).toBe("PENDING");

    const last = await prisma.auditEntry.findFirstOrThrow({ where: { orderId: failedId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    expect(last).toMatchObject({ fromStatus: "FAILED", toStatus: "PENDING", actor: "admin" });

    const html = await (await get(`/orders/${failedId}`, admin)).text();
    expect(html).toContain("Retry requested by admin");
    expect(html).not.toMatch(/<button\b[^>]*>[^<]*Retry order/); // no longer FAILED

    // A second retry is refused: the order is PENDING now.
    expect((await postRetry(failedId, admin)).status).toBe(409);
  });
});
