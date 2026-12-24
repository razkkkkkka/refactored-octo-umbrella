import { z } from "zod";
import { fail, ok, type Result } from "./result";

/** Schemas give message keys ("required"), so the interface can show each problem in the reader's language. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): Result<z.output<S>> {
  const result = schema.safeParse(input);
  if (result.success) return ok(result.data);
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join(".")] ??= /^[a-z_]+$/.test(issue.message) ? issue.message : "invalid_value";
  return fail("VALIDATION", "check_fields", fields);
}

/** Stored and compared in small letters. The longest address that can receive mail has 254 characters. */
export const emailAddress = z.string().trim().toLowerCase().min(1, "required").pipe(z.email("email_invalid").max(254, "too_long"));
export const isId = (id: unknown): id is string => z.guid().safeParse(id).success;
