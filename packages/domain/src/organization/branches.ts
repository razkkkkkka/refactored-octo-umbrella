import { sqlState, type Database, type Identity, type Tx } from "@clinic-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { fail, fromDatabaseError, ok, type Result } from "../shared/result";
import { isId, parse } from "../shared/validate";
import { isVersion, versionColumn, versionInput } from "../shared/version";
import { holdsForOrganization, timezones } from "./access";

/** People in the pilot market type 0812..., 62812... or +62 (0)812.... Stored in international format. */
function internationalPhone(typed: string) {
  const compact = typed.replace(/[\s().-]/g, "").replace(/^00/, "+");
  return compact.replace(/^(\+620?|620?|0)(?=\d)/, "+62");
}

const branchInput = z.object({
  name: z.string().trim().min(1, "required").max(120, "too_long"),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "code_format"),
  timezone: z.enum(timezones),
  phone: z.string().transform(internationalPhone).pipe(z.string().regex(/^(\+[1-9][0-9]{6,14})?$/, "phone_invalid")),
  address: z.string().transform((s) => s.replace(/\r\n?/g, "\n").trim()).pipe(z.string().max(500, "too_long")),
});
const changeInput = z.object({ version: versionInput });

export interface Branch {
  id: string;
  name: string;
  code: string;
  timezone: string;
  phone: string | null;
  address: string | null;
  version: string;
}

/**
 * One clinic's active or archived branches whose name or code contains `search`.
 * Not paginated: a clinic has few branches, and every page of the workspace already carries them.
 */
export function listBranches(db: Database, identity: Identity, organizationId: string, filter: { archived: boolean; search: string }): Promise<Branch[]> {
  const search = filter.search.trim();
  return db.withUser(identity, (tx) =>
    tx
      .selectFrom("branches")
      .select(["id", "name", "code", "timezone", "phone", "address", versionColumn.as("version")])
      .where("organization_id", "=", organizationId)
      .where("archived_at", filter.archived ? "is not" : "is", null)
      // strpos, not like: % and _ are ordinary characters in a search.
      .$if(search !== "", (q) => q.where(sql<boolean>`(strpos(lower(name), lower(${search})) > 0 or strpos(lower(code), lower(${search})) > 0)`))
      .orderBy("name")
      .orderBy("code")
      .execute(),
  );
}

export async function createBranch(db: Database, identity: Identity, organizationId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(branchInput, input);
  if (!parsed.ok) return parsed;
  return managing(db, identity, organizationId, async (tx) => {
    await tx.insertInto("branches").values({ organization_id: organizationId, ...columns(parsed.data) }).execute();
    return ok(null);
  });
}

export async function updateBranch(db: Database, identity: Identity, organizationId: string, branchId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(branchInput.extend(changeInput.shape), input);
  if (!parsed.ok) return parsed;
  return change(db, identity, organizationId, branchId, parsed.data.version, false, columns(parsed.data));
}

/**
 * Hides the branch from daily use. Its records stay, and so does its code. The database refuses the last active one,
 * cancels open invitations to it, and lets roles limited to it rest until the branch is restored.
 */
export async function archiveBranch(db: Database, identity: Identity, organizationId: string, branchId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(changeInput, input);
  if (!parsed.ok) return parsed;
  return change(db, identity, organizationId, branchId, parsed.data.version, false, { archived_at: new Date() });
}

export async function restoreBranch(db: Database, identity: Identity, organizationId: string, branchId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(changeInput, input);
  if (!parsed.ok) return parsed;
  return change(db, identity, organizationId, branchId, parsed.data.version, true, { archived_at: null });
}

const columns = ({ name, code, timezone, phone, address }: z.output<typeof branchInput>) => ({ name, code, timezone, phone: phone || null, address: address || null });

/** Changes one branch that is archived or active as expected, unless someone changed it since `version`. */
async function change(
  db: Database, identity: Identity, organizationId: string, branchId: string, version: string, archived: boolean,
  values: Partial<ReturnType<typeof columns>> & { archived_at?: Date | null },
): Promise<Result<null>> {
  if (!isId(branchId)) return fail("NOT_FOUND", "not_found");
  return managing(db, identity, organizationId, async (tx) => {
    const changed = await tx
      .updateTable("branches")
      .set(values)
      .where("organization_id", "=", organizationId)
      .where("id", "=", branchId)
      .where("archived_at", archived ? "is not" : "is", null)
      .where(isVersion(version))
      .executeTakeFirst();
    if (changed.numUpdatedRows) return ok(null);
    const exists = await tx.selectFrom("branches").select("id").where("organization_id", "=", organizationId).where("id", "=", branchId).executeTakeFirst();
    return exists ? fail("CONFLICT", "changed_meanwhile") : fail("NOT_FOUND", "not_found");
  });
}

async function managing(db: Database, identity: Identity, organizationId: string, work: (tx: Tx) => Promise<Result<null>>): Promise<Result<null>> {
  try {
    return await db.withUser(identity, async (tx) =>
      (await holdsForOrganization(tx, organizationId, "branches.manage")) ? work(tx) : fail("FORBIDDEN", "not_allowed"),
    );
  } catch (error) {
    // The only unique value a person chooses here is the code. Archived branches keep theirs.
    if (sqlState(error) === "23505") return fail("CONFLICT", "check_fields", { code: "code_taken" });
    return fromDatabaseError(error);
  }
}
