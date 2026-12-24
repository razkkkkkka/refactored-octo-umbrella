import type { Database, Identity, Tx } from "@clinic-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { pageSize, toPage, type Page } from "../shared/page";
import { fail, fromDatabaseError, ok, type AppError, type Result } from "../shared/result";
import { isId, parse } from "../shared/validate";
import { canGrantRole, holdsForOrganization, holdsSomewhere } from "./access";

export interface MemberRole {
  roleId: string;
  role: string;
  /** Null: the whole clinic. */
  branchId: string | null;
  branch: string | null;
  /** Limited to an archived branch, so it gives nothing until that branch is restored. */
  resting: boolean;
  /** Whether the caller may take this role away. */
  removable: boolean;
}

export interface Member {
  id: string;
  name: string;
  /** Only for people who manage members. */
  email: string | null;
  isCaller: boolean;
  roles: MemberRole[];
  /** Identifies this set of roles. Sent back with a change, so that nobody overwrites a newer one unseen. */
  version: string;
  /** Whether the caller may suspend or reactivate this person. */
  maySetStatus: boolean;
}

type Status = "active" | "suspended";

/** Which roles a member had when an edit began. An assignment is only ever added or removed, never changed. */
const rolesVersion = (memberId: ReturnType<typeof sql.ref>) =>
  sql<string>`(select md5(coalesce(string_agg(v.id::text, ',' order by v.id), '')) from member_role_assignments v where v.member_id = ${memberId})`;

/** One clinic's active or suspended members whose name, or email if the caller may see it, contains `search`. Empty without `members.read`. */
export function listMembers(
  db: Database, identity: Identity, organizationId: string, filter: { status: Status; search: string; after?: string | undefined },
): Promise<Page<Member>> {
  const search = filter.search.trim().toLowerCase();
  const after = isId(filter.after) ? filter.after : undefined;
  return db.withUser(identity, async (tx) => {
    if (!(await holdsSomewhere(tx, organizationId, "members.read"))) return { items: [], next: null };
    const managesAll = await holdsForOrganization(tx, organizationId, "members.manage");
    const { rows: [caller] } = await sql<{ owner: boolean }>`select app.is_owner(${organizationId}) as owner`.execute(tx);
    const page = toPage(
      await tx
        .selectFrom("organization_members as m")
        .innerJoin("profiles as p", "p.id", "m.user_id")
        .leftJoin(sql<{ member_id: string; email: string }>`app.member_emails(${organizationId})`.as("e"), "e.member_id", "m.id")
        .select(["m.id", "m.user_id", "p.full_name", "e.email", sql<boolean>`app.member_is_owner(m.id)`.as("owner"), rolesVersion(sql.ref("m.id")).as("version")])
        .where("m.organization_id", "=", organizationId)
        .where("m.status", "=", filter.status)
        // strpos, not like: % and _ are ordinary characters in a search.
        .$if(search !== "", (q) => q.where(sql<boolean>`(strpos(lower(p.full_name), ${search}) > 0 or strpos(e.email, ${search}) > 0)`))
        .$if(after !== undefined, (q) =>
          q.where(sql<boolean>`(lower(p.full_name), m.id) > (
            select lower(lp.full_name), lm.id from organization_members lm join profiles lp on lp.id = lm.user_id
            where lm.organization_id = ${organizationId} and lm.id = ${after})`))
        .orderBy(sql`lower(p.full_name)`)
        .orderBy("m.id")
        .limit(pageSize + 1)
        .execute(),
    );
    const ids = page.items.map((m) => m.id);
    const roles = ids.length
      ? await tx
          .selectFrom("member_role_assignments as a")
          .innerJoin("roles as r", "r.id", "a.role_id")
          .leftJoin("branches as b", "b.id", "a.branch_id")
          .select(["a.member_id", "a.role_id", "r.name as role", "a.branch_id", "b.name as branch", sql<boolean>`b.archived_at is not null`.as("resting")])
          .select(sql<boolean>`app.can_grant_role(a.organization_id, a.role_id, a.branch_id)`.as("removable"))
          .where("a.organization_id", "=", organizationId)
          .where("a.member_id", "in", ids)
          .orderBy("r.name")
          .orderBy("b.name")
          .execute()
      : [];
    return {
      next: page.next,
      items: page.items.map((m) => {
        const isCaller = m.user_id === identity.userId;
        return {
          id: m.id,
          name: m.full_name,
          email: m.email,
          isCaller,
          version: m.version,
          maySetStatus: managesAll && !isCaller && (!m.owner || caller!.owner),
          roles: roles
            .filter((r) => r.member_id === m.id)
            .map((r) => ({ roleId: r.role_id, role: r.role, branchId: r.branch_id, branch: r.branch, resting: r.resting, removable: r.removable && !isCaller })),
        };
      }),
    };
  });
}

export interface GrantableRole {
  id: string;
  name: string;
  /** Whether the caller may give this role for the whole clinic. */
  wholeClinic: boolean;
  /** Active branches where the caller may give this role. */
  branches: { id: string; name: string }[];
}

/** What the caller may hand out in this clinic. The database applies the same rule again to every change. */
export function listGrantableRoles(db: Database, identity: Identity, organizationId: string): Promise<GrantableRole[]> {
  return db.withUser(identity, async (tx) => {
    if (!(await holdsSomewhere(tx, organizationId, "members.manage"))) return [];
    const { rows } = await sql<{ id: string; name: string; branch_id: string | null; branch: string | null }>`
      select r.id, r.name, s.id as branch_id, s.name as branch
      from roles r
      cross join (select null::uuid as id, null::text as name
                  union all select id, name from branches where organization_id = ${organizationId} and archived_at is null) s
      where r.organization_id = ${organizationId} and app.can_grant_role(r.organization_id, r.id, s.id)
      order by lower(r.name), r.id, lower(s.name), s.id`.execute(tx);
    const roles = new Map<string, GrantableRole>();
    for (const row of rows) {
      const role = roles.get(row.id) ?? { id: row.id, name: row.name, wholeClinic: false, branches: [] };
      roles.set(row.id, role);
      if (row.branch_id === null) role.wholeClinic = true;
      else role.branches.push({ id: row.branch_id, name: row.branch! });
    }
    return [...roles.values()];
  });
}

const rolesInput = z.object({
  version: z.string().regex(/^[0-9a-f]{32}$/),
  // No branch means the whole clinic.
  roles: z.array(z.object({ roleId: z.guid("required"), branchId: z.guid().nullable() })).min(1, "role_required").max(100),
});

/** Leaves the member with exactly these roles. Only what changes needs the caller's own access, so roles they cannot give stay untouched. */
export async function setMemberRoles(db: Database, identity: Identity, organizationId: string, memberId: string, input: unknown): Promise<Result<null>> {
  const parsed = parse(rolesInput, input);
  if (!parsed.ok) return parsed;
  return managing(db, identity, organizationId, memberId, async (tx) => {
    // Two people changing the same member take turns. Not a row lock: branch managers may not update the member itself.
    await sql`select pg_advisory_xact_lock(hashtextextended(${memberId}, 0))`.execute(tx);
    const { rows: [state] } = await sql<{ version: string }>`select ${rolesVersion(sql.ref("m.id"))} as version from organization_members m where m.id = ${memberId}`.execute(tx);
    if (state?.version !== parsed.data.version) return fail("CONFLICT", "changed_meanwhile");

    const current = await tx
      .selectFrom("member_role_assignments")
      .select(["id", "role_id", "branch_id"])
      .where("organization_id", "=", organizationId)
      .where("member_id", "=", memberId)
      .execute();
    const key = (roleId: string, branchId: string | null) => `${roleId}:${branchId}`.toLowerCase();
    const wanted = new Map(parsed.data.roles.map((r) => [key(r.roleId, r.branchId), r]));
    const held = new Set(current.map((a) => key(a.role_id, a.branch_id)));
    const removed = current.filter((a) => !wanted.has(key(a.role_id, a.branch_id)));
    const added = [...wanted].filter(([k]) => !held.has(k)).map(([, r]) => r);

    for (const [roleId, branchId] of [...removed.map((a) => [a.role_id, a.branch_id] as const), ...added.map((r) => [r.roleId, r.branchId] as const)]) {
      const { allowed } = await tx.selectNoFrom(canGrantRole(organizationId, roleId, branchId).as("allowed")).executeTakeFirstOrThrow();
      if (!allowed) return fail("FORBIDDEN", "beyond_own_access");
    }
    const branches = [...new Set(added.flatMap((r) => r.branchId ?? []))];
    if (branches.length) {
      const active = await tx.selectFrom("branches").select("id").where("organization_id", "=", organizationId).where("id", "in", branches).where("archived_at", "is", null).execute();
      if (active.length < branches.length) return fail("CONFLICT", "branch_archived");
    }

    if (added.length) {
      await tx.insertInto("member_role_assignments").values(added.map((r) => ({ organization_id: organizationId, member_id: memberId, role_id: r.roleId, branch_id: r.branchId }))).execute();
    }
    if (removed.length) {
      const gone = await tx.deleteFrom("member_role_assignments").where("organization_id", "=", organizationId).where("id", "in", removed.map((a) => a.id)).executeTakeFirst();
      // The caller lost the permission since the check above. Thrown, so that the added roles are undone too.
      if (Number(gone.numDeletedRows) < removed.length) throw new Refusal({ code: "FORBIDDEN", reason: "beyond_own_access" });
    }
    return ok(null);
  });
}

/** Ends the person's access to this clinic from their next request, and cancels the invitations they sent. Their roles stay for a return. */
export const suspendMember = (db: Database, identity: Identity, organizationId: string, memberId: string) =>
  setStatus(db, identity, organizationId, memberId, "active", "suspended");

export const reactivateMember = (db: Database, identity: Identity, organizationId: string, memberId: string) =>
  setStatus(db, identity, organizationId, memberId, "suspended", "active");

function setStatus(db: Database, identity: Identity, organizationId: string, memberId: string, from: Status, to: Status): Promise<Result<null>> {
  return managing(db, identity, organizationId, memberId, async (tx) => {
    // Suspension affects every branch, so managing members of one branch is not enough.
    if (!(await holdsForOrganization(tx, organizationId, "members.manage"))) return fail("FORBIDDEN", "not_allowed");
    const { rows: [rank] } = await sql<{ ok: boolean }>`select not app.member_is_owner(${memberId}) or app.is_owner(${organizationId}) as ok`.execute(tx);
    if (!rank!.ok) return fail("FORBIDDEN", "owner_only");
    const changed = await tx
      .updateTable("organization_members")
      .set({ status: to })
      .where("organization_id", "=", organizationId)
      .where("id", "=", memberId)
      .where("status", "=", from)
      .executeTakeFirst();
    return changed.numUpdatedRows ? ok(null) : fail("CONFLICT", "changed_meanwhile");
  });
}

/** A refusal found after something was already written. */
class Refusal extends Error {
  constructor(readonly error: AppError) {
    super(error.reason);
  }
}

/** For changes to one other member of this clinic. */
async function managing(db: Database, identity: Identity, organizationId: string, memberId: string, work: (tx: Tx) => Promise<Result<null>>): Promise<Result<null>> {
  if (!isId(memberId)) return fail("NOT_FOUND", "not_found");
  try {
    return await db.withUser(identity, async (tx) => {
      if (!(await holdsSomewhere(tx, organizationId, "members.manage"))) return fail("FORBIDDEN", "not_allowed");
      const member = await tx.selectFrom("organization_members").select("user_id").where("organization_id", "=", organizationId).where("id", "=", memberId).executeTakeFirst();
      if (!member) return fail("NOT_FOUND", "not_found");
      return member.user_id === identity.userId ? fail("FORBIDDEN", "own_access") : work(tx);
    });
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, error: error.error };
    return fromDatabaseError(error);
  }
}
