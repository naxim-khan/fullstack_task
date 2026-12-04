/**
 * Order status state machine.
 *
 * Pure: no I/O, no database and no authorization. It only answers whether a status change is
 * legal. Services call `assertTransition` before writing, and they handle persistence, the
 * audit entry and who may trigger a change (for example, retry is admin-only).
 *
 *   PENDING ──► PROVISIONING ──► ACTIVE
 *      ▲              │
 *      │              ▼
 *      └─────────── FAILED        (retry)
 */
import type { OrderStatus } from "@/generated/prisma/enums";
import { DomainError } from "@/domain/errors";

export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  PENDING: ["PROVISIONING"],
  PROVISIONING: ["ACTIVE", "FAILED"],
  ACTIVE: [],
  FAILED: ["PENDING"],
};

export class InvalidTransitionError extends DomainError {
  readonly code = "INVALID_TRANSITION";

  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
  ) {
    super(`Invalid order status transition: ${from} -> ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

/** Throws InvalidTransitionError unless `from -> to` is allowed. Same-status moves are rejected. */
export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}
