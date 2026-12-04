/**
 * One error shape for every route handler:
 *   { "error": { "code": "VALIDATION_FAILED", "message": "...", "issues"?: [...] } }
 * Domain errors map to an HTTP status by `code`. Anything else is a 500 with no internal details.
 */
import { NextResponse } from "next/server";
import { DomainError, ValidationError, type DomainErrorCode } from "@/domain/errors";

const STATUS: Record<DomainErrorCode, number> = {
  VALIDATION_FAILED: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  IDEMPOTENCY_CONFLICT: 409,
  INVALID_TRANSITION: 409,
};

export interface ErrorBody {
  error: { code: DomainErrorCode | "INTERNAL_ERROR"; message: string; issues?: unknown };
}

export function errorResponse(err: unknown): NextResponse<ErrorBody> {
  if (err instanceof DomainError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err instanceof ValidationError ? { issues: err.issues } : {}),
        },
      },
      { status: STATUS[err.code] },
    );
  }
  console.error(err);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong" } },
    { status: 500 },
  );
}
