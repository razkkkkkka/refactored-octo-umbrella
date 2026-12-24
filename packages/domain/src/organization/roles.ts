import { sqlState, type Database, type Identity, type Tx } from "@clinic-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { fail, fromDatabaseError, ok, Refusal, type Result } from "../shared/result";
import { isId, parse } from "../shared/validate";
import { holdsForOrganization, lockRole, needsMembersRead, permissionKeys, type PermissionKey } from "./access";

export interface Role {
  id: string;
  name: string;
  permissions: PermissionKey[];
  /** People who have this role, suspended ones included. */
  members: number;
  /** Invitations that can still be accepted. */
  invitations: number;
  isOwner: boolean;
  /** One of the roles every clinic starts with. They can be changed, except Owner, but not deleted. */
  isStarting: boolean;
  /** The caller has this role. */
  isCallers: boolean;
  editable: boolean;
  /** Identifies this state of the role. Sent back with a change, so that nobody overwrites a newer one unseen. */
  version: string;
}

const permissionsOf = sql<PermissionKey[]>`array(select p.permission_key from role_permissions p where p.organization_id = r.organization_id and p.role_id = r.id order by p.permission_key)`;
const versionOf = sql<string>`md5(r.name || ${"\n"} || array_to_string(${permissionsOf}, ','))`;

/** All roles of one clinic, Owner first. Not paginated: a clinic has few. Empty without `roles.manage` for the whole clinic. */
export function listRoles(db: Database, identity: Identity, organizationId: string): Promise<Role[]> {
  return db.withUser(identity, async (tx) => {
    if (!(await holdsForOrganization(tx, organizationId, "roles.manage"))) return [];
    const { rows } = await sql<Role>`
      select r.id, r.name, ${permissionsOf} as permissions, u.members, u.invitations, ${versionOf} as version,
             r.template_key is not distinct from 'owner' as "isOwner", r.template_key is not null as "isStarting",
             app.may_edit_role(r.id) as editable,
             exists (select from member_role_assignments a join organization_members m on m.id = a.member_id
                     where a.organization_id = r.organization_id and a.role_id = r.id and m.user_id = ${identity.userId}) as "isCallers"
      from roles r join app.role_usage(${organizationId}) u on u.role_id = r.id
      where r.organization_id = ${organizationId}
      order by r.template_key is not distinct from 'owner' desc, lower(r.name), r.id`.execute(tx);
    return rows;
  });
}

const roleInput = z.object({
  name: z.string().trim().min(1, "required").max(60, "too_long"),
  permissions: z
    .array(z.enum(permissionKeys))
    .min(1, "permission_required")
    .refine((keys) => keys.includes("members.read") || !keys.some((k) => needsMembersRead.includes(k)), "needs_members_read"),
});
const changeInput = z.object({ version: z.string().regex(/^[0-9a-f]{32}$/) });

export async function createRole(db: Database, identity: Identity, organizationId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(roleInput, input);
  if (!parsed.ok) return parsed;
  const { name, permissions } = parsed.data;
  return managing(db, identity, organizationId, async (tx) => {
    if (!(await holdsAll(tx, organizationId, permissions))) return fail("FORBIDDEN", "beyond_own_access");
    const { id } = await tx.insertInto("roles").values({ organization_id: organizationId, name }).returning("id").executeTakeFirstOrThrow();
    await allow(tx, organizationId, id, [...new Set(permissions)]);
    return ok(null);
  });
}

/** Leaves the role with this name and exactly these permissions. It counts from the next request of everyone who has it. */
export async function updateRole(db: Database, identity: Identity, organizationId: string, roleId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(roleInput.extend(changeInput.shape), input);
  if (!parsed.ok) return parsed;
  const { name, permissions, version } = parsed.data;
  return managing(db, identity, organizationId, async (tx) => {
    const role = await take(tx, organizationId, roleId, version);
    if (!role.ok) return role;
    if (role.data.templateKey === "owner") return fail("FORBIDDEN", "owner_role");
    if (!role.data.editable) return fail("FORBIDDEN", "own_role");

    const added = [...new Set(permissions)].filter((k) => !role.data.permissions.includes(k));
    const removed = role.data.permissions.filter((k) => !permissions.includes(k));
    // Taking away counts too, as with the roles of a member.
    if (!(await holdsAll(tx, organizationId, [...added, ...removed]))) return fail("FORBIDDEN", "beyond_own_access");
    if (name !== role.data.name) {
      const renamed = await tx.updateTable("roles").set({ name }).where("organization_id", "=", organizationId).where("id", "=", roleId).executeTakeFirst();
      if (!renamed.numUpdatedRows) throw lostAccess();
    }
    if (added.length) await allow(tx, organizationId, roleId, added);
    if (removed.length) {
      const gone = await tx.deleteFrom("role_permissions").where("organization_id", "=", organizationId).where("role_id", "=", roleId).where("permission_key", "in", removed).executeTakeFirst();
      if (Number(gone.numDeletedRows) < removed.length) throw lostAccess();
    }
    return ok(null);
  });
}

/** Only for roles the clinic added. The database refuses while someone has the role or can still accept an invitation to it. */
export async function deleteRole(db: Database, identity: Identity, organizationId: string, roleId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(changeInput, input);
  if (!parsed.ok) return parsed;
  return managing(db, identity, organizationId, async (tx) => {
    const role = await take(tx, organizationId, roleId, parsed.data.version);
    if (!role.ok) return role;
    if (role.data.templateKey !== null) return fail("FORBIDDEN", "starting_role");
    const gone = await tx.deleteFrom("roles").where("organization_id", "=", organizationId).where("id", "=", roleId).executeTakeFirst();
    return gone.numDeletedRows ? ok(null) : fail("FORBIDDEN", "not_allowed");
  });
}

/** The caller lost the permission between the check and the change. */
const lostAccess = () => new Refusal({ code: "FORBIDDEN", reason: "beyond_own_access" });

/** Reserves the role for this change, unless it is no longer as it was in `version`. */
async function take(tx: Tx, organizationId: string, roleId: string, version: string) {
  if (!isId(roleId)) return fail("NOT_FOUND", "not_found");
  await lockRole(tx, roleId, "alone");
  const { rows: [role] } = await sql<{ name: string; templateKey: string | null; permissions: PermissionKey[]; version: string; editable: boolean }>`
    select r.name, r.template_key as "templateKey", ${permissionsOf} as permissions, ${versionOf} as version, app.may_edit_role(r.id) as editable
    from roles r where r.organization_id = ${organizationId} and r.id = ${roleId}`.execute(tx);
  if (!role) return fail("NOT_FOUND", "not_found");
  return role.version === version ? ok(role) : fail("CONFLICT", "changed_meanwhile");
}

/** Whether the caller holds each of these for the whole clinic. */
async function holdsAll(tx: Tx, organizationId: string, permissions: PermissionKey[]): Promise<boolean> {
  for (const permission of permissions) if (!(await holdsForOrganization(tx, organizationId, permission))) return false;
  return true;
}

const allow = (tx: Tx, organizationId: string, roleId: string, permissions: PermissionKey[]) =>
  tx.insertInto("role_permissions").values(permissions.map((permission_key) => ({ organization_id: organizationId, role_id: roleId, permission_key }))).execute();

async function managing(db: Database, identity: Identity, organizationId: string, work: (tx: Tx) => Promise<Result<null>>): Promise<Result<null>> {
  try {
    return await db.withUser(identity, async (tx) =>
      (await holdsForOrganization(tx, organizationId, "roles.manage")) ? work(tx) : fail("FORBIDDEN", "not_allowed"),
    );
  } catch (error) {
    if (sqlState(error) === "23505") return fail("CONFLICT", "check_fields", { name: "role_name_taken" });
    return fromDatabaseError(error);
  }
}
