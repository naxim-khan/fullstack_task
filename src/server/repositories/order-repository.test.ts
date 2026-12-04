import { describe, expect, it } from "vitest";
import { listOrdersPage, type Db } from "./order-repository";

/** Captures the query listOrdersPage sends, without a database. */
function capture() {
  const calls: unknown[] = [];
  const db = { order: { findMany: async (args: unknown) => (calls.push(args), []) } } as unknown as Db;
  return { db, calls };
}

const cursor = {
  createdAt: new Date("2026-12-04T08:00:00.000Z"),
  id: "0f8fad5b-d9cb-469f-a165-70867728950e",
  direction: "next" as const,
};

describe("listOrdersPage query contract", () => {
  it("sorts by created_at DESC then id DESC, so ties have one fixed order", async () => {
    const { db, calls } = capture();
    await listOrdersPage(db, { customerId: "c1", take: 21 });
    expect(calls[0]).toMatchObject({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 21, where: { customerId: "c1" } });
  });

  it("with a cursor: range bound plus the (created_at, id) tie-break", async () => {
    const { db, calls } = capture();
    await listOrdersPage(db, { customerId: "c1", cursor, take: 21 });
    expect(calls[0]).toMatchObject({
      where: {
        customerId: "c1",
        createdAt: { lte: cursor.createdAt },
        OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }],
      },
    });
  });

  it("customerId undefined (admin) means no customer filter at all", async () => {
    const { db, calls } = capture();
    await listOrdersPage(db, { customerId: undefined, take: 5 });
    expect((calls[0] as { where: object }).where).toEqual({});
  });

  it("backwards (prev): the mirrored bound and ascending order, so LIMIT keeps rows nearest the cursor", async () => {
    const { db, calls } = capture();
    await listOrdersPage(db, { customerId: "c1", cursor: { ...cursor, direction: "prev" }, take: 21 });
    expect(calls[0]).toMatchObject({
      where: {
        createdAt: { gte: cursor.createdAt },
        OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  });

  it("status and provider filters combine with AND, alongside the cursor", async () => {
    const { db, calls } = capture();
    await listOrdersPage(db, { customerId: undefined, filters: { status: "FAILED", provider: "GOOGLE" }, cursor, take: 21 });
    expect(calls[0]).toMatchObject({ where: { status: "FAILED", provider: "GOOGLE", createdAt: { lte: cursor.createdAt } } });
  });
});
