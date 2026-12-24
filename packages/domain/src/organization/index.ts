import { sqlState, type Database, type Identity } from "@clinic-os/db";
import { sql } from "kysely";
import { z } from "zod";
import type { Locale } from "../identity";
import { fail, fromDatabaseError, ok, type Result } from "../shared/result";
import { parse } from "../shared/validate";

/** The pilot market. The database accepts any IANA zone and currency, so another country only needs more choices here. */
export const timezones = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"] as const;
export type Timezone = (typeof timezones)[number];
const pilotCurrency = "IDR";

export type PermissionKey = "organization.manage" | "branches.manage" | "members.read" | "members.manage" | "roles.manage" | "audit.read";

const name = z.string().trim().min(2, "too_short").max(120, "too_long");

export const createOrganizationInput = z.object({
  name,
  address: z.string().trim().toLowerCase().max(48, "too_long").regex(/^(?!.*--)[a-z0-9][a-z0-9-]+[a-z0-9]$/, "address_format"),
  branchName: z.string().trim().min(1, "required").max(120, "too_long"),
  timezone: z.enum(timezones),
});

/** Creates the clinic, its first branch, its default roles and the caller's ownership together, or nothing at all. */
export async function createOrganization(db: Database, identity: Identity, locale: Locale, input: unknown): Promise<Result<{ slug: string }>> {
  const parsed = parse(createOrganizationInput, input);
  if (!parsed.ok) return parsed;
  const { name: clinicName, address, branchName, timezone } = parsed.data;
  try {
    await db.withUser(identity, (tx) =>
      sql`select app.create_organization(${clinicName}, ${address}, ${pilotCurrency}, ${locale}, ${branchName}, 'MAIN', ${timezone})`.execute(tx),
    );
    return ok({ slug: address });
  } catch (error) {
    // In use, or reserved for one of our own pages. Everything else was checked above.
    if (["23505", "23514"].includes(sqlState(error) ?? "")) return fail("CONFLICT", "check_fields", { address: "address_taken" });
    return fromDatabaseError(error);
  }
}

export interface OrganizationSummary {
  slug: string;
  name: string;
}

export function listMyOrganizations(db: Database, identity: Identity): Promise<OrganizationSummary[]> {
  return db.withUser(identity, (tx) =>
    tx
      .selectFrom("organizations as o")
      .innerJoin("organization_members as m", "m.organization_id", "o.id")
      .select(["o.slug", "o.name"])
      .where("m.user_id", "=", identity.userId)
      .where("m.status", "=", "active")
      .where("o.status", "=", "active")
      .orderBy("o.name")
      .orderBy("o.slug")
      .execute(),
  );
}

export interface Workspace extends OrganizationSummary {
  id: string;
  /** Identifies this state of the clinic's details. Sent back with an edit, so that nobody overwrites a newer change unseen. */
  version: string;
  /** The clinic asks for two-factor and this session has not passed it. Nothing but the name is available then. */
  secondFactorRequired: boolean;
  branches: { id: string; name: string; code: string; timezone: string }[];
  /** The caller's roles. No branch means the whole clinic. */
  access: { role: string; branch: string | null }[];
  /** True when the caller holds this permission for the whole clinic. */
  can(permission: PermissionKey): boolean;
}

/** Undefined for an address that does not exist and for one the caller does not belong to: they must look the same. */
export function getWorkspace(db: Database, identity: Identity, slug: string): Promise<Workspace | undefined> {
  return db.withUser(identity, async (tx) => {
    const org = await tx
      .selectFrom("organizations as o")
      .innerJoin("organization_members as m", "m.organization_id", "o.id")
      .select(["o.id", "o.slug", "o.name", "o.require_mfa", "m.id as member_id", sql<string>`o.updated_at::text`.as("version")])
      .where("o.slug", "=", slug)
      .where("o.status", "=", "active")
      .where("m.user_id", "=", identity.userId)
      .where("m.status", "=", "active")
      .executeTakeFirst();
    if (!org) return undefined;

    const grants = await sql<{ permission_key: string }>`
      select permission_key from app.my_grants() where organization_id = ${org.id} and branch_id is null`.execute(tx);
    const branches = await tx
      .selectFrom("branches")
      .select(["id", "name", "code", "timezone"])
      .where("organization_id", "=", org.id)
      .where("archived_at", "is", null)
      .orderBy("name")
      .execute();
    const access = await tx
      .selectFrom("member_role_assignments as a")
      .innerJoin("roles as r", "r.id", "a.role_id")
      .leftJoin("branches as b", "b.id", "a.branch_id")
      .select(["r.name as role", "b.name as branch"])
      .where("a.organization_id", "=", org.id)
      .where("a.member_id", "=", org.member_id)
      .orderBy("r.name")
      .execute();

    const held = new Set(grants.rows.map((g) => g.permission_key));
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      version: org.version,
      secondFactorRequired: org.require_mfa && identity.aal !== "aal2",
      branches,
      access,
      can: (permission) => held.has(permission),
    };
  });
}

const updateInput = z.object({ name, version: z.string().regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?[+-]\d\d(:\d\d)?$/) });

export async function updateOrganization(db: Database, identity: Identity, organizationId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(updateInput, input);
  if (!parsed.ok) return parsed;
  return db.withUser(identity, async (tx) => {
    const allowed = await sql`select from app.orgs_with('organization.manage') as id where id = ${organizationId}`.execute(tx);
    if (!allowed.rows.length) return fail("FORBIDDEN", "not_allowed");
    const changed = await tx
      .updateTable("organizations")
      .set({ name: parsed.data.name })
      .where("id", "=", organizationId)
      .where(sql<boolean>`updated_at = ${parsed.data.version}::timestamptz`)
      .executeTakeFirst();
    return changed.numUpdatedRows ? ok(null) : fail("CONFLICT", "changed_meanwhile");
  });
}
