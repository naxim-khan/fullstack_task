import { describe, expect, it } from "vitest";
import type { OrderStatus } from "@/generated/prisma/enums";
import { assertTransition, canTransition, InvalidTransitionError } from "./order-state-machine";

// Expected result for every (from, to) pair, written out by hand rather than derived from the
// implementation. The Record types make the compiler reject a missing status on either axis.
const EXPECTED: Record<OrderStatus, Record<OrderStatus, boolean>> = {
  PENDING: { PENDING: false, PROVISIONING: true, ACTIVE: false, FAILED: false },
  PROVISIONING: { PENDING: false, PROVISIONING: false, ACTIVE: true, FAILED: true },
  ACTIVE: { PENDING: false, PROVISIONING: false, ACTIVE: false, FAILED: false },
  FAILED: { PENDING: true, PROVISIONING: false, ACTIVE: false, FAILED: false },
};

const PAIRS = (Object.keys(EXPECTED) as OrderStatus[]).flatMap((from) =>
  (Object.keys(EXPECTED[from]) as OrderStatus[]).map((to) => ({
    from,
    to,
    allowed: EXPECTED[from][to],
  })),
);

describe("order state machine", () => {
  it("covers all 16 status pairs", () => {
    expect(PAIRS).toHaveLength(16);
  });

  it.each(PAIRS)("$from -> $to allowed=$allowed", ({ from, to, allowed }) => {
    expect(canTransition(from, to)).toBe(allowed);

    if (allowed) {
      expect(() => assertTransition(from, to)).not.toThrow();
    } else {
      expect(() => assertTransition(from, to)).toThrow(InvalidTransitionError);
    }
  });

  it("allows exactly four transitions", () => {
    const allowed = PAIRS.filter(({ from, to }) => canTransition(from, to));
    expect(allowed.map(({ from, to }) => `${from}->${to}`).sort()).toEqual(
      ["FAILED->PENDING", "PENDING->PROVISIONING", "PROVISIONING->ACTIVE", "PROVISIONING->FAILED"],
    );
  });

  it("rejects every same-status move", () => {
    for (const s of Object.keys(EXPECTED) as OrderStatus[]) {
      expect(canTransition(s, s)).toBe(false);
    }
  });

  it("only FAILED can go back to PENDING (retry)", () => {
    const toPending = PAIRS.filter(({ from, to }) => to === "PENDING" && canTransition(from, to));
    expect(toPending.map((p) => p.from)).toEqual(["FAILED"]);
  });

  it("ACTIVE is terminal", () => {
    const fromActive = PAIRS.filter(({ from, to }) => from === "ACTIVE" && canTransition(from, to));
    expect(fromActive).toHaveLength(0);
  });

  it("error carries from/to and a stable code", () => {
    try {
      assertTransition("ACTIVE", "PENDING");
      expect.unreachable("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      const err = e as InvalidTransitionError;
      expect(err.code).toBe("INVALID_TRANSITION");
      expect(err.from).toBe("ACTIVE");
      expect(err.to).toBe("PENDING");
      expect(err.message).toBe("Invalid order status transition: ACTIVE -> PENDING");
    }
  });
});
