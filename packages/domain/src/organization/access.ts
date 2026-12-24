import type { Tx } from "@clinic-os/db";
import { sql } from "kysely";

/** The pilot market. The database accepts any IANA zone and currency, so another country only needs more choices here. */
export const timezones = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"] as const;
export type Timezone = (typeof timezones)[number];

export type PermissionKey = "organization.manage" | "branches.manage" | "members.read" | "members.manage" | "roles.manage" | "audit.read";

/** Whether the caller holds this permission for the whole clinic, not only for one branch. */
export async function holdsForOrganization(tx: Tx, organizationId: string, permission: PermissionKey): Promise<boolean> {
  const { rows } = await sql`select from app.orgs_with(${permission}) as id where id = ${organizationId}`.execute(tx);
  return rows.length > 0;
}
