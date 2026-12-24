import type { z } from "zod";
import { fail, ok, type Result } from "./result";

/** Schemas give message keys ("required"), so the interface can show each problem in the reader's language. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): Result<z.output<S>> {
  const result = schema.safeParse(input);
  if (result.success) return ok(result.data);
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join(".")] ??= /^[a-z_]+$/.test(issue.message) ? issue.message : "invalid_value";
  return fail("VALIDATION", "check_fields", fields);
}
