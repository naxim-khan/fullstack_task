import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/domain/actor";
import { prisma } from "@/server/db";
import { submitCreateOrder } from "@/server/forms/create-order-form";
import { resetDatabase } from "./helpers";

let alice: Actor;
let admin: Actor;
const asUser = (actor: Actor) => ({ id: actor.userId, role: actor.role });

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};
const valid = { idempotencyKey: "form-key-0001", domain: "acme.com", provider: "google", mailboxCount: "3" };

beforeEach(async () => {
  ({ alice, admin } = await resetDatabase());
});

describe("submitCreateOrder (the create-order form's server side)", () => {
  it("signed out: rejected with a form error, values kept, nothing written", async () => {
    const result = await submitCreateOrder(null, form(valid));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.formError).toMatch(/session has ended/i);
    expect(result.state.values).toEqual(valid);
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.auditEntry.count()).toBe(0);
  });

  it("invalid fields: per-field errors, entered values and the same idempotency key echoed back", async () => {
    const entered = { ...valid, domain: "not a domain", mailboxCount: "51", provider: "yahoo" };
    const result = await submitCreateOrder(asUser(alice), form(entered));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.state.values).toEqual(entered);
    expect(Object.keys(result.state.fieldErrors).sort()).toEqual(["domain", "mailboxCount", "provider"]);
    expect(result.state.fieldErrors.mailboxCount).toMatch(/at most 50/);
    expect(result.state.formError).toBeUndefined();
    expect(result.state.attempt).toBe(1);
    expect(await prisma.order.count()).toBe(0);
  });

  it("retry with the same key after a failure creates exactly one order", async () => {
    const first = await submitCreateOrder(asUser(alice), form({ ...valid, mailboxCount: "0" }));
    expect(first.ok).toBe(false);
    if (first.ok) return;

    // The user fixes the field; the form still carries the key it was rendered with.
    const fixed = { ...first.state.values, mailboxCount: "3" };
    const second = await submitCreateOrder(asUser(alice), form(fixed));
    const replay = await submitCreateOrder(asUser(alice), form(fixed)); // e.g. double click / resubmit

    expect(second).toMatchObject({ ok: true, created: true });
    expect(replay).toMatchObject({ ok: true, created: false });
    if (second.ok && replay.ok) expect(replay.orderId).toBe(second.orderId);
    expect(await prisma.order.count({ where: { customerId: alice.userId } })).toBe(1);
  });

  it("same key, different order: conflict message, no second order", async () => {
    await submitCreateOrder(asUser(alice), form(valid));
    const result = await submitCreateOrder(asUser(alice), form({ ...valid, domain: "other.com" }));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.formError).toMatch(/already used/);
    expect(await prisma.order.count()).toBe(1);
  });

  it("admins cannot place orders; a tampered or missing key is a form error", async () => {
    const asAdmin = await submitCreateOrder(asUser(admin), form(valid));
    expect(!asAdmin.ok && asAdmin.state.formError).toMatch(/Only customer accounts/);

    const noKey = await submitCreateOrder(asUser(alice), form({ ...valid, idempotencyKey: "" }));
    expect(!noKey.ok && noKey.state.formError).toMatch(/expired/);
    expect(await prisma.order.count()).toBe(0);
  });

  it("never echoes back unbounded input", async () => {
    const result = await submitCreateOrder(asUser(alice), form({ ...valid, domain: "a".repeat(10_000) }));
    expect(!result.ok && result.state.values.domain.length).toBe(300);
  });
});
