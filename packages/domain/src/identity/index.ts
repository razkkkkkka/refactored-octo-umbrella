import type { Database, Identity } from "@clinic-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { ok, type Result } from "../shared/result";
import { parse } from "../shared/validate";

export const locales = ["id", "en"] as const;
export type Locale = (typeof locales)[number];

export const profileInput = z.object({
  fullName: z.string().trim().min(1, "required").max(120, "too_long"),
  locale: z.enum(locales),
});

export interface Account {
  fullName: string;
  locale: Locale;
  hasSecondFactor: boolean;
}

/** Undefined when the session was signed out or the account is gone, even if the token has not expired yet. */
export function getAccount(db: Database, identity: Identity, sessionId: string): Promise<Account | undefined> {
  return db.withUser(identity, async (tx) => {
    const row = await tx
      .selectFrom("profiles")
      .select(["full_name", "locale", sql<boolean>`app.has_second_factor()`.as("has_second_factor")])
      .where("id", "=", identity.userId)
      .where(sql<boolean>`app.session_is_active(${sessionId})`)
      .executeTakeFirst();
    return row && { fullName: row.full_name, locale: row.locale as Locale, hasSecondFactor: row.has_second_factor };
  });
}

export async function updateProfile(db: Database, identity: Identity, input: unknown): Promise<Result<z.infer<typeof profileInput>>> {
  const parsed = parse(profileInput, input);
  if (!parsed.ok) return parsed;
  const { fullName, locale } = parsed.data;
  await db.withUser(identity, (tx) =>
    tx.updateTable("profiles").set({ full_name: fullName, locale }).where("id", "=", identity.userId).executeTakeFirstOrThrow(),
  );
  return ok(parsed.data);
}
