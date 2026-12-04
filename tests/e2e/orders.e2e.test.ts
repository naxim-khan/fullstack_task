import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { prisma } from "@/server/db";
import { hashSessionToken } from "@/server/services/auth-service";

// My orders + create-order over HTTP against the production build (see global-setup.ts).
const baseUrl = inject("baseUrl");
const COOKIE = "mom_session";
const tokens: string[] = [];
const createdOrderIds: string[] = [];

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

function postOrder(body: unknown, cookie?: string, origin: string | null = baseUrl) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  return fetch(`${baseUrl}/api/orders`, { method: "POST", redirect: "manual", headers, body: JSON.stringify(body) });
}

let n = 0;
const newOrder = (over: Record<string, unknown> = {}) => ({
  idempotencyKey: `e2e-order-${Date.now()}-${n++}`,
  domain: `e2e${n}.example.com`,
  provider: "google",
  mailboxCount: 2,
  ...over,
});

let alice: string;
let bob: string;
let admin: string;

beforeAll(async () => {
  [alice, bob, admin] = await Promise.all([signIn(ALICE), signIn(BOB), signIn(ADMIN)]);
});

afterAll(async () => {
  const ids = [
    ...createdOrderIds,
    ...(await prisma.order.findMany({ where: { idempotencyKey: { startsWith: "e2e-" } }, select: { id: true } })).map((o) => o.id),
  ];
  await prisma.auditEntry.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.mailbox.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.order.deleteMany({ where: { id: { in: ids } } });
  await prisma.session.deleteMany({ where: { tokenHash: { in: tokens.map(hashSessionToken) } } });
  await prisma.$disconnect();
});

describe("signed-out access", () => {
  it.each(["/orders", "/orders/new"])("GET %s redirects to /login", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!, baseUrl).pathname).toBe("/login");
  });

  it("API: listing and creating are 401 and nothing is written", async () => {
    const before = await prisma.order.count();

    const list = await get("/api/orders");
    expect(list.status).toBe(401);
    expect((await list.json()).error.code).toBe("UNAUTHENTICATED");

    const create = await postOrder(newOrder());
    expect(create.status).toBe(401);

    const stale = await postOrder(newOrder(), `${COOKIE}=revoked-or-made-up-token`);
    expect(stale.status).toBe(401);

    expect(await prisma.order.count()).toBe(before);
  });

  it("form: a signed-out server-action POST to /orders/new never reaches the action", async () => {
    const before = await prisma.order.count();
    const res = await fetch(`${baseUrl}/orders/new`, {
      method: "POST",
      redirect: "manual",
      headers: { origin: baseUrl, "next-action": "0".repeat(42), "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(newOrder() as unknown as Record<string, string>),
    });
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!, baseUrl).pathname).toBe("/login");
    expect(await prisma.order.count()).toBe(before);
  });

  it("a cross-site POST is rejected before auth (403)", async () => {
    expect((await postOrder(newOrder(), alice, "https://evil.example")).status).toBe(403);
  });
});

describe("customer isolation", () => {
  it("each customer lists only their own orders; admins list everyone's", async () => {
    const created = await postOrder(newOrder({ domain: "alice-only.example.com" }), alice);
    expect(created.status).toBe(201);
    const { order } = await created.json();
    createdOrderIds.push(order.id);

    const ids = async (cookie: string) =>
      ((await (await get("/api/orders", cookie)).json()).orders as { id: string }[]).map((o) => o.id);

    expect(await ids(alice)).toContain(order.id);
    expect(await ids(bob)).not.toContain(order.id);
    expect(await ids(admin)).toContain(order.id);

    // The HTML page too.
    expect(await (await get("/orders", alice)).text()).toContain("alice-only.example.com");
    expect(await (await get("/orders", bob)).text()).not.toContain("alice-only.example.com");
  });

  it("a smuggled customerId is ignored: the order belongs to the caller", async () => {
    const bobUser = await prisma.user.findUniqueOrThrow({ where: { email: BOB.email } });
    const res = await postOrder(newOrder({ customerId: bobUser.id }), alice);
    const { order } = await res.json();
    createdOrderIds.push(order.id);
    expect(order.customerId).not.toBe(bobUser.id);
  });

  it("replaying the same idempotency key returns the same order (200), not a duplicate", async () => {
    const body = newOrder();
    const first = await postOrder(body, alice);
    const replay = await postOrder(body, alice);
    expect([first.status, replay.status]).toEqual([201, 200]);
    expect((await replay.json()).order.id).toBe((await first.json()).order.id);
  });
});

describe("pagination over HTTP", () => {
  it("pages bob's orders with identical timestamps: 20 + 5, no repeats, id DESC", async () => {
    const bobUser = await prisma.user.findUniqueOrThrow({ where: { email: BOB.email } });
    const stamp = new Date("2020-01-01T00:00:00.000Z"); // older than anything else bob has
    const rows = await prisma.order.createManyAndReturn({
      data: Array.from({ length: 25 }, (_, i) => ({
        customerId: bobUser.id,
        idempotencyKey: `e2e-tied-${i}`,
        domain: `tied${i}.example.com`,
        provider: "GOOGLE" as const,
        mailboxCount: 1,
        createdAt: stamp,
      })),
      select: { id: true },
    });
    createdOrderIds.push(...rows.map((r) => r.id));

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await get(`/api/orders${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, bob);
      expect(res.status).toBe(200);
      const page = (await res.json()) as { orders: { id: string; createdAt: string }[]; nextCursor: string | null };
      expect(page.orders.length).toBeLessThanOrEqual(20);
      seen.push(...page.orders.filter((o) => o.createdAt === stamp.toISOString()).map((o) => o.id));
      cursor = page.nextCursor;
      pages++;
    } while (cursor && pages < 10);

    expect(new Set(seen).size).toBe(25);
    expect(seen).toEqual(rows.map((r) => r.id).sort().reverse());
  });

  it("an invalid cursor is a 400 from the API and an error state on the page", async () => {
    const api = await get("/api/orders?cursor=not-a-cursor", alice);
    expect(api.status).toBe(400);
    expect((await api.json()).error.code).toBe("VALIDATION_FAILED");

    const page = await get("/orders?cursor=not-a-cursor", alice);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("This page link is invalid");
    expect(html).toContain('role="alert"');
  });
});

describe("pages", () => {
  it("new order form: labeled fields, native constraints, a per-render idempotency key", async () => {
    const html = await (await get("/orders/new", alice)).text();

    expect(html).toMatch(/<label\b[^>]*for="domain"/);
    expect(html).toMatch(/<legend\b[^>]*>Provider<\/legend>/);
    expect(html).toMatch(/<input\b[^>]*type="number"[^>]*min="1"[^>]*max="50"/);
    expect(html).toMatch(/<button\b[^>]*type="submit"[^>]*>[^<]*Place order/);

    const key = (h: string) => h.match(/name="idempotencyKey" value="([^"]+)"/)?.[1];
    const second = await (await get("/orders/new", alice)).text();
    expect(key(html)).toMatch(/^[0-9a-f-]{36}$/);
    expect(key(second)).not.toBe(key(html)); // each new form is a new order
  });

  it("admins get an explanation instead of the order form", async () => {
    const html = await (await get("/orders/new", admin)).text();
    expect(html).toContain("Only customers place orders");
    expect(html).not.toContain('name="idempotencyKey"');
  });

  it("orders page: heading per role, sidebar marks the right link", async () => {
    const forAlice = await (await get("/orders", alice)).text();
    expect(forAlice).toMatch(/<h1\b[^>]*>My orders<\/h1>/);
    // Attribute order is React's choice, so look at whole <a> tags.
    const links = (href: string) => (forAlice.match(/<a\b[^>]*>/g) ?? []).filter((t) => t.includes(`href="${href}"`));
    expect(links("/orders").some((t) => t.includes('aria-current="page"'))).toBe(true);
    expect(links("/orders/new").length).toBeGreaterThan(0);
    expect(links("/orders/new").some((t) => t.includes("aria-current"))).toBe(false); // exact match only

    const forAdmin = await (await get("/orders", admin)).text();
    expect(forAdmin).toMatch(/<h1\b[^>]*>All orders<\/h1>/);
    expect(forAdmin).not.toContain('href="/orders/new"');
  });
});
