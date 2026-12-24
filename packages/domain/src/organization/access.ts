import type { Tx } from "@clinic-os/db";
import { sql } from "kysely";

/** The pilot market. The database accepts any IANA zone and currency, so another country only needs more choices here. */
export const timezones = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"] as const;
export type Timezone = (typeof timezones)[number];

/** Everything a role can allow, as in the database. */
export const permissionKeys = ["members.read", "members.manage", "organization.manage", "branches.manage", "roles.manage", "audit.read"] as const;
export type PermissionKey = (typeof permissionKeys)[number];
/** These work on people in the team list, so they are of no use to someone who cannot see it. */
export const needsMembersRead: readonly PermissionKey[] = ["members.manage", "roles.manage"];

/** Whether the caller holds this permission for the whole clinic, not only for one branch. */
export async function holdsForOrganization(tx: Tx, organizationId: string, permission: PermissionKey): Promise<boolean> {
  const { rows } = await sql`select from app.orgs_with(${permission}) as id where id = ${organizationId}`.execute(tx);
  return rows.length > 0;
}

/** Whether the caller holds this permission for the whole clinic or for at least one of its branches. */
export async function holdsSomewhere(tx: Tx, organizationId: string, permission: PermissionKey): Promise<boolean> {
  const { rows } = await sql`select from app.orgs_with_any_scope(${permission}) as id where id = ${organizationId}`.execute(tx);
  return rows.length > 0;
}

/**
 * Takes turns with everyone else who changes this role ("alone"), or who creates or ends invitations to it ("shared").
 * Taken before any row is locked: deleting a role also ends its expired invitations, and would otherwise deadlock with resending one.
 */
export const lockRole = (tx: Tx, roleId: string, mode: "alone" | "shared") =>
  (mode === "alone"
    ? sql`select pg_advisory_xact_lock(hashtextextended(${roleId.toLowerCase()}, 0))`
    : sql`select pg_advisory_xact_lock_shared(hashtextextended(${roleId.toLowerCase()}, 0))`
  ).execute(tx);

/** Whether the caller may hand out, or take back, this role at this scope. No branch means the whole clinic. */
export const canGrantRole = (organizationId: string, roleId: string, branchId: string | null) =>
  sql<boolean>`app.can_grant_role(${organizationId}, ${roleId}, ${branchId})`;
