import { sqlState } from "@clinic-os/db";

export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL";

/** `reason` is a key into the message catalogue; the interface decides the wording and language. */
export interface AppError {
  code: ErrorCode;
  reason: string;
  fields?: Record<string, string>;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (code: ErrorCode, reason: string, fields?: Record<string, string>): Result<never> => ({
  ok: false,
  error: fields ? { code, reason, fields } : { code, reason },
});

/** A refusal found after something was already written. Thrown inside a transaction, so that it is undone. */
export class Refusal extends Error {
  constructor(readonly error: AppError) {
    super(error.reason);
  }
}

const known: Record<string, AppError> = {
  "42501": { code: "FORBIDDEN", reason: "not_allowed" },
  "23503": { code: "NOT_FOUND", reason: "reference_missing" },
  "23505": { code: "CONFLICT", reason: "already_exists" },
  "23514": { code: "VALIDATION", reason: "invalid_value" },
  BC001: { code: "CONFLICT", reason: "last_owner" },
  BC002: { code: "CONFLICT", reason: "last_branch" },
  BC003: { code: "VALIDATION", reason: "unknown_timezone" },
  BC004: { code: "NOT_FOUND", reason: "invitation_not_valid" },
  BC005: { code: "CONFLICT", reason: "branch_archived" },
  BC006: { code: "CONFLICT", reason: "role_in_use" },
};

/** Turns a refusal, by the database or thrown on purpose, into an expected failure. Anything unrecognized is a bug, so it is rethrown. */
export function fromDatabaseError(error: unknown): Result<never> {
  if (error instanceof Refusal) return { ok: false, error: error.error };
  const match = known[sqlState(error) ?? ""];
  if (!match) throw error;
  return { ok: false, error: match };
}
