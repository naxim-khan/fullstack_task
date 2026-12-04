/**
 * Typed domain errors. Route handlers map `code` to an HTTP status and a consistent JSON body.
 * They never inspect the message text.
 */
export type DomainErrorCode =
  | "VALIDATION_FAILED"
  | "INVALID_CREDENTIALS"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "IDEMPOTENCY_CONFLICT"
  | "INVALID_TRANSITION";

export abstract class DomainError extends Error {
  abstract readonly code: DomainErrorCode;
}

export interface FieldIssue {
  path: string;
  message: string;
}

export class ValidationError extends DomainError {
  readonly code = "VALIDATION_FAILED";

  constructor(readonly issues: readonly FieldIssue[]) {
    super("Input validation failed");
    this.name = "ValidationError";
  }
}

/** Wrong email or password. Deliberately does not say which. */
export class InvalidCredentialsError extends DomainError {
  readonly code = "INVALID_CREDENTIALS";

  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

export class UnauthenticatedError extends DomainError {
  readonly code = "UNAUTHENTICATED";

  constructor(message = "Sign in required") {
    super(message);
    this.name = "UnauthenticatedError";
  }
}

export class ForbiddenError extends DomainError {
  readonly code = "FORBIDDEN";

  constructor(message = "Not allowed") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends DomainError {
  readonly code = "NOT_FOUND";

  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

/** The idempotency key was already used by this customer for a different payload. */
export class IdempotencyConflictError extends DomainError {
  readonly code = "IDEMPOTENCY_CONFLICT";

  constructor(readonly existingOrderId: string) {
    super("Idempotency key was already used with a different order payload");
    this.name = "IdempotencyConflictError";
  }
}
