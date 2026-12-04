import { describe, expect, it } from "vitest";
import { createMockProviders, MockMailboxProvider } from "./mock-provider";

/** Deterministic random: returns the given values in order. */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => {
    const v = values[i++];
    if (v === undefined) throw new Error("random() called more times than scripted");
    return v;
  };
};

const noSleep = (calls: number[]) => async (ms: number) => {
  calls.push(ms);
};

describe("MockMailboxProvider", () => {
  const request = { orderId: "o1", address: "mailbox01@example.com" };

  it("succeeds when the roll is at or above the failure rate", async () => {
    const sleeps: number[] = [];
    const p = new MockMailboxProvider("GOOGLE", {
      failureRate: 0.2,
      minDelayMs: 1000,
      maxDelayMs: 3000,
      random: sequence(0.5, 0.2), // delay roll, failure roll
      sleep: noSleep(sleeps),
    });

    const result = await p.provisionMailbox(request);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.externalId).toMatch(/^google-/);
    expect(sleeps).toEqual([2000]); // 1000 + 0.5 * 2000
  });

  it("fails when the roll is below the failure rate, with a provider-specific message", async () => {
    const p = new MockMailboxProvider("MICROSOFT", {
      failureRate: 0.2,
      minDelayMs: 0,
      maxDelayMs: 0,
      random: sequence(0, 0.19),
      sleep: noSleep([]),
    });

    const result = await p.provisionMailbox(request);

    expect(result).toEqual({
      ok: false,
      error: "Microsoft Graph: tenant throttled (mock) for mailbox01@example.com",
    });
  });

  it("failureRate 0 always succeeds and 1 always fails", async () => {
    const opts = { minDelayMs: 0, maxDelayMs: 0, sleep: noSleep([]) };
    const never = new MockMailboxProvider("GOOGLE", { ...opts, failureRate: 0, random: () => 0 });
    const always = new MockMailboxProvider("GOOGLE", { ...opts, failureRate: 1, random: () => 0.999 });
    expect((await never.provisionMailbox(request)).ok).toBe(true);
    expect((await always.provisionMailbox(request)).ok).toBe(false);
  });

  it("rejects invalid options", () => {
    expect(() => new MockMailboxProvider("GOOGLE", { failureRate: 1.5, minDelayMs: 0, maxDelayMs: 0 })).toThrow();
    expect(() => new MockMailboxProvider("GOOGLE", { failureRate: 0.2, minDelayMs: 5, maxDelayMs: 1 })).toThrow();
  });

  it("createMockProviders builds one provider per enum value from env", () => {
    const registry = createMockProviders({ PROVIDER_FAILURE_RATE: "0", PROVIDER_MIN_DELAY_MS: "0", PROVIDER_MAX_DELAY_MS: "0" });
    expect(registry.GOOGLE.name).toBe("GOOGLE");
    expect(registry.MICROSOFT.name).toBe("MICROSOFT");
    expect(() => createMockProviders({ PROVIDER_FAILURE_RATE: "abc" })).toThrow(/Expected a number/);
  });
});
