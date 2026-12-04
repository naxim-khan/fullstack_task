import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/domain/actor";
import { prisma } from "@/server/db";
import { createOrder } from "@/server/services/order-service";
import { getDashboardOverview } from "@/server/services/dashboard-service";
import { resetDatabase } from "./helpers";

let alice: Actor;
let bob: Actor;
let admin: Actor;

const order = (key: string, mailboxCount: number, provider = "google") => ({
  idempotencyKey: `dash-${key}-000000`,
  domain: `${key}.example.com`,
  provider,
  mailboxCount,
});

beforeEach(async () => {
  ({ alice, bob, admin } = await resetDatabase());
  const a1 = await createOrder(alice, order("a1", 2));
  await createOrder(alice, order("a2", 3, "microsoft"));
  const b1 = await createOrder(bob, order("b1", 5));
  // Statuses set directly: this test is about the read model, not the state machine.
  await prisma.order.update({ where: { id: a1.order.id }, data: { status: "ACTIVE" } });
  await prisma.order.update({ where: { id: b1.order.id }, data: { status: "FAILED" } });
});

describe("getDashboardOverview", () => {
  it("admin: counts and lists every customer's orders", async () => {
    const overview = await getDashboardOverview(admin);

    expect(overview.scope).toBe("all");
    expect(overview.stats).toEqual({
      totalOrders: 3,
      totalMailboxes: 10,
      byStatus: { PENDING: 1, PROVISIONING: 0, ACTIVE: 1, FAILED: 1 },
    });
    expect(overview.recentOrders.map((o) => o.customerEmail).sort()).toEqual([
      "alice@test.local",
      "alice@test.local",
      "bob@test.local",
    ]);
  });

  it("customer: sees only their own orders, never another customer's", async () => {
    const overview = await getDashboardOverview(alice);

    expect(overview.scope).toBe("own");
    expect(overview.stats).toEqual({
      totalOrders: 2,
      totalMailboxes: 5,
      byStatus: { PENDING: 1, PROVISIONING: 0, ACTIVE: 1, FAILED: 0 },
    });
    expect(overview.recentOrders).toHaveLength(2);
    expect(overview.recentOrders.every((o) => o.customerEmail === "alice@test.local")).toBe(true);
  });

  it("lists newest first and clamps the limit to 1..50", async () => {
    const newest = await getDashboardOverview(admin, { limit: 1 });
    expect(newest.recentOrders.map((o) => o.domain)).toEqual(["b1.example.com"]);

    expect((await getDashboardOverview(admin, { limit: 0 })).recentOrders).toHaveLength(1);
    expect((await getDashboardOverview(admin, { limit: 1000 })).recentOrders).toHaveLength(3);
  });

  it("a customer with no orders gets zeroed stats and an empty list", async () => {
    await prisma.order.deleteMany({ where: { customerId: bob.userId } });
    const overview = await getDashboardOverview(bob);

    expect(overview.stats).toEqual({
      totalOrders: 0,
      totalMailboxes: 0,
      byStatus: { PENDING: 0, PROVISIONING: 0, ACTIVE: 0, FAILED: 0 },
    });
    expect(overview.recentOrders).toEqual([]);
  });
});
