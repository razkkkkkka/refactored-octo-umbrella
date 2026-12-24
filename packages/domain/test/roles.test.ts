import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { admin, clinic, customRole, db, member, memberIdOf, memberWith, person, type Clinic } from "../../db/test/fixtures";
import {
  acceptInvitation, createRole, deleteRole, getWorkspace, inviteMember, listBranches, listInvitations, listMembers, listRoles, permissionKeys, resendInvitation, revokeInvitation, setMemberRoles,
  suspendMember, updateBranch, updateOrganization, updateRole, type PermissionKey, type Result, type Role,
} from "../src/index";

type Who = Clinic["owner"];
const outcome = (r: Result<unknown>) => (r.ok ? "allowed" : `${r.error.code} ${r.error.reason}`);
const newEmail = () => `${randomUUID()}@example.test`;
const find = async (c: Clinic, id: string): Promise<Role> => (await listRoles(db, c.owner, c.id)).find((r) => r.id === id)!;
const byName = async (c: Clinic, name: string) => (await listRoles(db, c.owner, c.id)).find((r) => r.name === name);
/** Saves the role as it is now, except for what is given. */
const save = async (c: Clinic, who: Who, id: string, change: { name?: string; permissions?: PermissionKey[] }) => {
  const { name, permissions, version } = await find(c, id);
  return updateRole(db, who, c.id, id, { name, permissions, version, ...change });
};
const remove = async (c: Clinic, who: Who, id: string) => outcome(await deleteRole(db, who, c.id, id, { version: (await find(c, id)).version }));
const invite = async (c: Clinic, roleId: string, email = newEmail()) => {
  const sent = await inviteMember(db, c.owner, c.id, { email, roleId, branchId: null });
  if (!sent.ok) throw new Error(outcome(sent));
  return sent.data.token;
};
const expire = (email: string) => admin.query("update invitations set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where email = $1", [email]);
const slugOf = async (c: Clinic) => (await admin.query("select slug from organizations where id = $1", [c.id])).rows[0].slug as string;
const all = [...permissionKeys];

test("the application knows every permission in the database", async () => {
  const { rows } = await admin.query("select key from permissions order by key");
  expect(rows.map((r) => r.key)).toEqual([...permissionKeys].sort());
});

describe("the list", () => {
  test("shows what each role allows and how much it is used, Owner first", async () => {
    const c = await clinic();
    const [desk, gone] = [await member(c, "receptionist", c.mainBranch), await member(c, "receptionist")];
    await admin.query("insert into member_role_assignments (organization_id, member_id, role_id, branch_id) values ($1, $2, $3, $4)", [c.id, desk.memberId, c.roles.receptionist, c.secondBranch]);
    await suspendMember(db, c.owner, c.id, gone.memberId);
    const [late, taken] = [newEmail(), await person()];
    await invite(c, c.roles.receptionist);
    await invite(c, c.roles.receptionist, late);
    await expire(late);
    expect(outcome(await acceptInvitation(db, taken, await invite(c, c.roles.therapist, taken.email)))).toBe("allowed");
    const roles = await listRoles(db, c.owner, c.id);
    expect(roles.map((r) => r.name)).toEqual(["Pemilik", "Admin", "Keuangan", "Manajer", "Pemasaran", "Resepsionis", "Terapis"]);
    expect(roles[0]).toMatchObject({ isOwner: true, isStarting: true, isCallers: true, editable: false, members: 1, invitations: 0, permissions: [...all].sort() });
    // One person with the role in two branches counts once; a suspended person counts; an expired invitation does not.
    expect(roles[5]).toMatchObject({ isOwner: false, isStarting: true, isCallers: false, editable: true, members: 2, invitations: 1, permissions: ["members.read"] });
    expect(roles[6]).toMatchObject({ members: 1, invitations: 0 });
  });
  test("counts invitations also for someone who may not see them, and is empty without the permission", async () => {
    const [c, other] = await Promise.all([clinic(), clinic()]);
    const roleId = await customRole(c, "Editor", ["members.read", "roles.manage"]);
    const [editor, branchEditor] = [await memberWith(c, roleId), await memberWith(c, roleId, c.mainBranch)];
    await invite(c, c.roles.receptionist);
    const seen = await listRoles(db, editor, c.id);
    expect(seen.find((r) => r.id === c.roles.receptionist)!.invitations).toBe(1);
    expect(seen.filter((r) => !r.editable).map((r) => r.name)).toEqual(["Pemilik", "Editor"]);
    for (const who of [other.owner, branchEditor, await member(c, "manager")]) expect(await listRoles(db, who, c.id)).toEqual([]);
  });
  test("keeps two clinics of one person apart", async () => {
    const [first, second] = await Promise.all([clinic(), clinic()]);
    const { rows } = await admin.query("insert into organization_members (organization_id, user_id) values ($1, $2) returning id", [second.id, first.owner.userId]);
    await admin.query("insert into member_role_assignments (organization_id, member_id, role_id) values ($1, $2, $3)", [second.id, rows[0].id, second.roles.owner]);
    expect((await listRoles(db, first.owner, first.id)).map((r) => r.id).sort()).toEqual(Object.values(first.roles).sort());
    const { version } = await find(second, second.roles.finance);
    expect(outcome(await updateRole(db, first.owner, first.id, second.roles.finance, { name: "X", permissions: ["members.read"], version }))).toBe("NOT_FOUND not_found");
    const added = await customRole(second, "Added", ["members.read"]);
    expect(outcome(await deleteRole(db, first.owner, first.id, added, { version: (await find(second, added)).version }))).toBe("NOT_FOUND not_found");
  });
});

describe("each permission opens its own part and nothing else", () => {
  let c: Clinic, slug: string;
  beforeAll(async () => {
    c = await clinic();
    slug = await slugOf(c);
  });
  /** One real use of each permission. */
  const uses: Record<PermissionKey, (who: Who) => Promise<boolean>> = {
    "members.read": async (who) => (await listMembers(db, who, c.id, { status: "active", search: "" })).items.length > 0,
    // Only roles that allow no more than this person has can be handed out, so this one is as small as possible.
    "members.manage": async (who) => (await inviteMember(db, who, c.id, { email: newEmail(), roleId: c.roles.receptionist, branchId: c.mainBranch })).ok,
    "organization.manage": async (who) => (await updateOrganization(db, who, c.id, { name: "Test Clinic", version: (await getWorkspace(db, who, slug))!.version })).ok,
    "branches.manage": async (who) => {
      const branch = (await listBranches(db, who, c.id, { archived: false, search: "" })).find((b) => b.id === c.mainBranch)!;
      return (await updateBranch(db, who, c.id, branch.id, { ...branch, phone: "", address: "" })).ok;
    },
    "roles.manage": async (who) => (await createRole(db, who, c.id, { name: randomUUID(), permissions: ["members.read"] })).ok,
    "audit.read": async (who) => (await db.withUser(who, (tx) => tx.selectFrom("audit_logs").select("id").where("organization_id", "=", c.id).limit(1).execute())).length > 0,
  };
  const works = async (who: Who) => {
    const found: PermissionKey[] = [];
    for (const key of permissionKeys) if (await uses[key](who)) found.push(key);
    return found;
  };
  test.each(permissionKeys)("%s", async (key) => {
    const permissions = [...new Set<PermissionKey>(key === "members.manage" || key === "roles.manage" ? ["members.read", key] : [key])];
    expect(outcome(await createRole(db, c.owner, c.id, { name: key, permissions }))).toBe("allowed");
    const { id } = (await byName(c, key))!;
    expect(await works(await memberWith(c, id))).toEqual(permissions);
    // For one branch only the team permissions have a meaning. The rest concerns the whole clinic.
    const inBranch = await memberWith(c, id, c.mainBranch);
    expect(await works(inBranch)).toEqual(permissions.filter((k) => k.startsWith("members.")));
    // Whatever the role allows, its holder sees the branches and what the role is called.
    const home = (await getWorkspace(db, inBranch, slug))!;
    expect([home.branches.length, home.access, home.withoutAccess]).toEqual([2, [{ role: key, branch: "Main", resting: false }], false]);
  });
  test("the owner can use them all", async () => expect(await works(c.owner)).toEqual(all));
});

describe("creating", () => {
  test("needs a free name, at least one permission, and seeing the team to manage it", async () => {
    const [c, other] = await Promise.all([clinic(), clinic()]);
    const create = async (input: unknown) => {
      const r = await createRole(db, c.owner, c.id, input);
      return r.ok ? "allowed" : r.error.fields;
    };
    expect(await create({ name: "  Kasir ", permissions: ["members.read", "audit.read", "audit.read"] })).toBe("allowed");
    expect(await byName(c, "Kasir")).toMatchObject({ permissions: ["audit.read", "members.read"], isStarting: false, members: 0, invitations: 0, editable: true });
    expect(await create({ name: "kasir", permissions: ["members.read"] })).toEqual({ name: "role_name_taken" });
    expect(await create({ name: " ", permissions: [] })).toEqual({ name: "required", permissions: "permission_required" });
    for (const key of ["members.manage", "roles.manage"]) expect(await create({ name: "X", permissions: [key] })).toEqual({ permissions: "needs_members_read" });
    expect(await create({ name: "X", permissions: ["everything"] })).toEqual({ "permissions.0": "invalid_value" });
    // Another clinic can use the same name.
    expect(outcome(await createRole(db, other.owner, other.id, { name: "Kasir", permissions: ["members.read"] }))).toBe("allowed");
  });
  test("is refused without the permission, and beyond one's own access", async () => {
    const [c, other] = await Promise.all([clinic(), clinic()]);
    const roleId = await customRole(c, "Editor", ["members.read", "roles.manage"]);
    const [editor, branchEditor, manager] = [await memberWith(c, roleId), await memberWith(c, roleId, c.mainBranch), await member(c, "manager")];
    // Holding it for one branch is not enough to put it into a role that can apply everywhere.
    await admin.query("insert into member_role_assignments (organization_id, member_id, role_id, branch_id) values ($1, $2, $3, $4)", [c.id, editor.memberId, c.roles.admin, c.mainBranch]);
    const input = { name: "New", permissions: ["members.read"] };
    for (const who of [other.owner, branchEditor, manager]) expect(outcome(await createRole(db, who, c.id, input))).toBe("FORBIDDEN not_allowed");
    expect(outcome(await createRole(db, editor, c.id, { ...input, permissions: ["members.read", "audit.read"] }))).toBe("FORBIDDEN beyond_own_access");
    expect(await byName(c, "New")).toBeUndefined();
    expect(outcome(await createRole(db, editor, c.id, input))).toBe("allowed");
  });
});

describe("changing", () => {
  test("counts at once for everyone who has the role, and is recorded", async () => {
    const c = await clinic();
    const [desk, slug] = [await member(c, "receptionist", c.mainBranch), await slugOf(c)];
    const can = async () => (await getWorkspace(db, desk, slug))!.canSomewhere("members.manage");
    expect(await can()).toBe(false);
    expect(outcome(await save(c, c.owner, c.roles.receptionist, { name: "Meja depan", permissions: ["members.read", "members.manage"] }))).toBe("allowed");
    expect(await can()).toBe(true);
    expect((await getWorkspace(db, desk, slug))!.access).toMatchObject([{ role: "Meja depan" }]);
    expect(outcome(await save(c, c.owner, c.roles.receptionist, { permissions: ["members.read"] }))).toBe("allowed");
    expect(await can()).toBe(false);
    const { rows } = await admin.query("select action, changes from audit_logs where entity_id = $1 and actor_id = $2 and action <> 'roles.insert' order by id offset 1", [c.roles.receptionist, c.owner.userId]);
    expect(rows).toMatchObject([
      { action: "roles.update", changes: { name: { from: "Resepsionis", to: "Meja depan" } } },
      { action: "role_permissions.insert", changes: { permission_key: { to: "members.manage" } } },
      { action: "role_permissions.delete", changes: { permission_key: { from: "members.manage" } } },
    ]);
  });
  test("an owner can change every role except Owner", async () => {
    const c = await clinic();
    for (const [name, id] of Object.entries(c.roles)) {
      expect(outcome(await save(c, c.owner, id, { permissions: ["members.read"] })), name).toBe(name === "owner" ? "FORBIDDEN owner_role" : "allowed");
      expect(outcome(await save(c, c.owner, id, { name: `New ${name}` })), name).toBe(name === "owner" ? "FORBIDDEN owner_role" : "allowed");
    }
    expect((await find(c, c.roles.owner)).permissions).toHaveLength(all.length);
  });
  test("nobody changes a role they have, but others may", async () => {
    const c = await clinic();
    const [boss, second] = [await member(c, "admin"), await customRole(c, "Second", ["members.read"])];
    expect(outcome(await save(c, boss, c.roles.admin, { permissions: ["members.read"] }))).toBe("FORBIDDEN own_role");
    expect(outcome(await save(c, boss, c.roles.admin, { name: "Mine" }))).toBe("FORBIDDEN own_role");
    expect(outcome(await save(c, boss, c.roles.owner, { name: "Mine" }))).toBe("FORBIDDEN owner_role");
    expect(outcome(await save(c, boss, second, { name: "Theirs" }))).toBe("allowed");
    await admin.query("insert into member_role_assignments (organization_id, member_id, role_id, branch_id) values ($1, $2, $3, $4)", [c.id, boss.memberId, second, c.mainBranch]);
    expect(outcome(await save(c, boss, second, { name: "Mine" }))).toBe("FORBIDDEN own_role");
    expect(await find(c, c.roles.admin)).toMatchObject({ name: "Admin", permissions: [...all].sort() });
    // Except an owner, whose access it cannot change.
    await admin.query("insert into member_role_assignments (organization_id, member_id, role_id) values ($1, $2, $3)", [c.id, await memberIdOf(c, c.owner), second]);
    expect(outcome(await save(c, c.owner, second, { name: "Everyone's" }))).toBe("allowed");
  });
  test("gives and takes only what one has oneself, and leaves the rest of the role alone", async () => {
    const c = await clinic();
    const editor = await memberWith(c, await customRole(c, "Editor", ["members.read", "roles.manage"]));
    const target = await customRole(c, "Target", ["members.read", "audit.read"]);
    const beyond = "FORBIDDEN beyond_own_access";
    expect(outcome(await save(c, editor, target, { name: "Changed", permissions: ["members.read"] }))).toBe(beyond);
    expect(outcome(await save(c, editor, target, { name: "Changed", permissions: ["members.read", "audit.read", "branches.manage"] }))).toBe(beyond);
    expect(await find(c, target)).toMatchObject({ name: "Target", permissions: ["audit.read", "members.read"] });
    expect(outcome(await save(c, editor, target, { name: "Changed", permissions: ["members.read", "audit.read", "roles.manage"] }))).toBe("allowed");
    expect(await find(c, target)).toMatchObject({ name: "Changed", permissions: ["audit.read", "members.read", "roles.manage"] });
  });
  test("is refused without the permission, for unknown roles, taken names and outdated pages", async () => {
    const [c, other] = await Promise.all([clinic(), clinic()]);
    const { version } = await find(c, c.roles.finance);
    const input = { name: "Kasir", permissions: ["members.read"], version };
    const branchEditor = await memberWith(c, await customRole(c, "Editor", ["members.read", "roles.manage"]), c.mainBranch);
    for (const who of [other.owner, branchEditor, await member(c, "manager")]) {
      expect(outcome(await updateRole(db, who, c.id, c.roles.finance, input))).toBe("FORBIDDEN not_allowed");
      expect(outcome(await deleteRole(db, who, c.id, c.roles.finance, { version }))).toBe("FORBIDDEN not_allowed");
    }
    for (const id of [other.roles.finance, randomUUID(), "x' or true --"]) {
      expect(outcome(await updateRole(db, c.owner, c.id, id, input))).toBe("NOT_FOUND not_found");
      expect(outcome(await deleteRole(db, c.owner, c.id, id, { version }))).toBe("NOT_FOUND not_found");
    }
    expect(await updateRole(db, c.owner, c.id, c.roles.finance, { ...input, name: "terapis" })).toMatchObject({ error: { code: "CONFLICT", fields: { name: "role_name_taken" } } });
    // Two people save from the same page: one of them is told. A change of permissions counts as much as a new name.
    const attempts = await Promise.all([{ ...input, name: "Keuangan", permissions: ["members.read", "audit.read"] }, input].map((i) => updateRole(db, c.owner, c.id, c.roles.finance, i)));
    expect(attempts.map(outcome).sort()).toEqual(["CONFLICT changed_meanwhile", "allowed"]);
    expect(outcome(await updateRole(db, c.owner, c.id, c.roles.finance, input))).toBe("CONFLICT changed_meanwhile");
  });
  test("an open invitation stays valid and gives what the role allows when it is accepted", async () => {
    const [c, guest] = [await clinic(), await person()];
    const token = await invite(c, c.roles.finance, guest.email);
    expect(outcome(await save(c, c.owner, c.roles.finance, { permissions: ["members.read", "audit.read"] }))).toBe("allowed");
    expect(outcome(await acceptInvitation(db, guest, token))).toBe("allowed");
    expect((await getWorkspace(db, guest, await slugOf(c)))!.can("audit.read")).toBe(true);
  });
});

describe("deleting", () => {
  test("is refused while someone has the role, also a suspended person, and for the starting roles", async () => {
    const c = await clinic();
    const id = await customRole(c, "Kasir", ["members.read"]);
    const cashier = await memberWith(c, id, c.mainBranch);
    expect(await remove(c, c.owner, id)).toBe("CONFLICT role_in_use");
    await suspendMember(db, c.owner, c.id, cashier.memberId);
    expect(await remove(c, c.owner, id)).toBe("CONFLICT role_in_use");
    const { version } = (await listMembers(db, c.owner, c.id, { status: "suspended", search: "" })).items[0]!;
    expect(outcome(await setMemberRoles(db, c.owner, c.id, cashier.memberId, { version, roles: [{ roleId: c.roles.therapist, branchId: null }] }))).toBe("allowed");
    expect(await remove(c, c.owner, id)).toBe("allowed");
    expect(await find(c, id)).toBeUndefined();
    for (const starting of Object.values(c.roles)) expect(await remove(c, c.owner, starting)).toBe("FORBIDDEN starting_role");
  });
  test("is refused while an invitation is open, and not by accepted, cancelled or expired ones", async () => {
    const [c, guest] = [await clinic(), await person()];
    const id = await customRole(c, "Kasir", ["members.read"]);
    const [cancelled, expired] = [newEmail(), newEmail()];
    expect(outcome(await acceptInvitation(db, guest, await invite(c, id, guest.email)))).toBe("allowed");
    await admin.query("update member_role_assignments set role_id = $2 where role_id = $1", [id, c.roles.therapist]);
    await invite(c, id, cancelled);
    await invite(c, id, expired);
    await expire(expired);
    expect(await remove(c, c.owner, id)).toBe("CONFLICT role_in_use");
    const open = async () => (await listInvitations(db, c.owner, c.id, { search: "" })).items;
    const [first, last] = [(await open()).find((i) => i.email === cancelled)!, (await open()).find((i) => i.email === expired)!];
    expect(outcome(await revokeInvitation(db, c.owner, c.id, first.id))).toBe("allowed");
    expect(await remove(c, c.owner, id)).toBe("allowed");
    // The history stays. The expired invitation can no longer be sent again, so it leaves the list.
    const { rows } = await admin.query("select count(*)::int as n from invitations where organization_id = $1 and role_id is null", [c.id]);
    expect(rows[0].n).toBe(3);
    expect(await open()).toEqual([]);
    for (const { id: ended } of [first, last]) expect(outcome(await resendInvitation(db, c.owner, c.id, ended))).toBe("CONFLICT changed_meanwhile");
  });
  test("refuses an outdated page", async () => {
    const c = await clinic();
    const id = await customRole(c, "Kasir", ["members.read"]);
    const { version } = await find(c, id);
    expect(outcome(await save(c, c.owner, id, { name: "Kasir utama" }))).toBe("allowed");
    expect(outcome(await deleteRole(db, c.owner, c.id, id, { version }))).toBe("CONFLICT changed_meanwhile");
  });
  test("never leaves an invitation or a member with a role that is gone", async () => {
    // Both orders, forced: the role is handed out while it is being deleted, and the other way round.
    const c = await clinic();
    const slow = await admin.connect();
    const desk = await member(c, "receptionist");
    const handOut = {
      invitation: `insert into invitations (organization_id, email, token_hash, role_id, invited_by) select $1, gen_random_uuid() || '@example.test', sha256(gen_random_uuid()::text::bytea), $2, '${c.owner.userId}'`,
      member: `insert into member_role_assignments (organization_id, member_id, role_id) select $1, '${desk.memberId}', $2`,
    };
    const pause = () => new Promise((resolve) => setTimeout(resolve, 300));
    try {
      for (const [name, insert] of Object.entries(handOut)) {
        const id = await customRole(c, name, ["members.read"]);
        await slow.query("begin");
        await slow.query(insert, [c.id, id]);
        const deleting = remove(c, c.owner, id);
        await pause();
        await slow.query("commit");
        expect(await deleting, name).toBe("CONFLICT role_in_use");

        const other = await customRole(c, `${name} 2`, ["members.read"]);
        await slow.query("begin");
        await slow.query("delete from roles where id = $1", [other]);
        const handing = admin.query(insert, [c.id, other]).then(() => "allowed", (e: { code: string }) => e.code);
        await pause();
        await slow.query("commit");
        expect(await handing, name).toBe("23503");
      }
    } finally {
      await slow.query("rollback");
      slow.release();
    }
  });
  test("does not get stuck with someone who sends an expired invitation again at the same moment", async () => {
    const c = await clinic();
    for (let round = 0; round < 15; round++) {
      const [id, email] = [await customRole(c, `Role ${round}`, ["members.read"]), newEmail()];
      await invite(c, id, email);
      await expire(email);
      const [invitation] = (await listInvitations(db, c.owner, c.id, { search: email })).items;
      const { version } = await find(c, id);
      const again = round % 2 ? () => resendInvitation(db, c.owner, c.id, invitation!.id) : () => inviteMember(db, c.owner, c.id, { email, roleId: id, branchId: null });
      const [deleted, sent] = (await Promise.all([deleteRole(db, c.owner, c.id, id, { version }), again()])).map(outcome);
      if (deleted === "allowed") expect(["CONFLICT changed_meanwhile", "NOT_FOUND reference_missing", "FORBIDDEN beyond_own_access"]).toContain(sent);
      else expect([deleted, sent]).toEqual(["CONFLICT role_in_use", "allowed"]);
    }
  });
});
