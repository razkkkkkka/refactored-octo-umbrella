import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { admin, clinic, db, member, memberIdOf, type Clinic } from "../../db/test/fixtures";
import {
  archiveBranch, getWorkspace, listBranches, listGrantableRoles, listMembers, reactivateMember, restoreBranch, setMemberRoles, suspendMember, type Member, type Result,
} from "../src/index";

type Who = Clinic["owner"];
const list = (c: Clinic, who: Who = c.owner, filter: { status?: "active" | "suspended"; search?: string; after?: string } = {}) =>
  listMembers(db, who, c.id, { status: "active", search: "", ...filter });
const find = async (c: Clinic, id: string, who: Who = c.owner, status: "active" | "suspended" = "active"): Promise<Member> => (await list(c, who, { status })).items.find((m) => m.id === id)!;
const outcome = (r: Result<unknown>) => (r.ok ? "allowed" : `${r.error.code} ${r.error.reason}`);
const role = (c: Clinic, name: keyof Clinic["roles"], branchId: string | null = null) => ({ roleId: c.roles[name], branchId });
const setRoles = async (c: Clinic, who: Who, memberId: string, roles: { roleId: string; branchId: string | null }[]) =>
  outcome(await setMemberRoles(db, who, c.id, memberId, { version: (await find(c, memberId)).version, roles }));
const rolesOf = async (c: Clinic, id: string) => (await find(c, id)).roles.map((r) => [r.role, r.branch]);
const rename = (who: Who, name: string) => admin.query("update profiles set full_name = $1 where id = $2", [name, who.userId]);
const setArchived = async (c: Clinic, branchId: string, archived: boolean) => {
  const { version } = (await listBranches(db, c.owner, c.id, { archived: !archived, search: "" })).find((b) => b.id === branchId)!;
  expect(await (archived ? archiveBranch : restoreBranch)(db, c.owner, c.id, branchId, { version })).toEqual({ ok: true, data: null });
};

describe("the list", () => {
  test("shows names and roles to everyone in the clinic, and email addresses only to those who manage members", async () => {
    const c = await clinic();
    const [desk, manager] = [await member(c, "receptionist", c.mainBranch), await member(c, "manager", c.secondBranch)];
    await Promise.all([rename(c.owner, "Ayu"), rename(desk, "Budi"), rename(manager, "Citra")]);
    const seen = await list(c, desk);
    expect(seen.items.map((m) => [m.name, m.email, m.isCaller, m.roles.map((r) => [r.role, r.branch])])).toEqual([
      ["Ayu", null, false, [["Pemilik", null]]],
      ["Budi", null, true, [["Resepsionis", "Main"]]],
      ["Citra", null, false, [["Manajer", "Second"]]],
    ]);
    expect(seen.items.some((m) => m.maySetStatus || m.roles.some((r) => r.removable))).toBe(false);
    expect((await list(c, manager)).items.map((m) => m.email)).toEqual([c.owner.email, desk.email, manager.email]);
  });
  test("search finds part of a name, or of an address the caller may see", async () => {
    const c = await clinic();
    const desk = await member(c, "receptionist");
    await Promise.all([rename(c.owner, "Ayu 100%"), rename(desk, "Budi")]);
    const names = async (who: Who, search: string) => (await list(c, who, { search })).items.map((m) => m.name);
    expect(await names(desk, " aYU ")).toEqual(["Ayu 100%"]);
    expect(await names(desk, "%")).toEqual(["Ayu 100%"]);
    expect(await names(c.owner, desk.email.slice(0, 20).toUpperCase())).toEqual(["Budi"]);
    expect(await names(desk, c.owner.email)).toEqual([]);
  });
  test("comes in pages without gaps or repeats, also when names are the same", async () => {
    const c = await clinic();
    await Promise.all(Array.from({ length: 27 }, () => member(c, "therapist")));
    const first = await list(c);
    const second = await list(c, c.owner, { after: first.next! });
    expect([first.items.length, second.items.length, second.next]).toEqual([25, 3, null]);
    expect(new Set([...first.items, ...second.items].map((m) => m.id)).size).toBe(28);
    // A made-up position starts from the beginning instead of failing.
    expect((await list(c, c.owner, { after: "x' or true --" })).items).toHaveLength(25);
  });
  test("is empty for a stranger, and for someone whose role does not include it", async () => {
    const [c, other] = [await clinic(), await clinic()];
    const desk = await member(c, "receptionist");
    await admin.query("delete from role_permissions where role_id = $1", [c.roles.receptionist]);
    for (const who of [other.owner, desk]) expect(await list(c, who)).toEqual({ items: [], next: null });
  });
});

describe("changing roles", () => {
  test("adds and removes only what differs, and the new access counts at once", async () => {
    const c = await clinic();
    const desk = await member(c, "receptionist", c.mainBranch);
    const before = await admin.query("select id from member_role_assignments where member_id = $1", [desk.memberId]);
    expect(await setRoles(c, c.owner, desk.memberId, [role(c, "receptionist", c.mainBranch), role(c, "admin"), role(c, "admin")])).toBe("allowed");
    expect(await rolesOf(c, desk.memberId)).toEqual([["Admin", null], ["Resepsionis", "Main"]]);
    expect((await admin.query("select id from member_role_assignments where id = $1", [before.rows[0].id])).rowCount).toBe(1);
    const { slug } = (await admin.query("select slug from organizations where id = $1", [c.id])).rows[0];
    expect((await getWorkspace(db, desk, slug))!.can("branches.manage")).toBe(true);
    expect(await setRoles(c, c.owner, desk.memberId, [role(c, "receptionist", c.mainBranch)])).toBe("allowed");
    expect((await getWorkspace(db, desk, slug))!.can("branches.manage")).toBe(false);
  });
  test("needs at least one role, and refuses an outdated page", async () => {
    const c = await clinic();
    const desk = await member(c, "receptionist");
    const { version } = await find(c, desk.memberId);
    expect(await setMemberRoles(db, c.owner, c.id, desk.memberId, { version, roles: [] })).toMatchObject({ error: { code: "VALIDATION", fields: { roles: "role_required" } } });
    const attempts = await Promise.all(["finance", "marketing"].map((r) => setMemberRoles(db, c.owner, c.id, desk.memberId, { version, roles: [role(c, r as "finance")] })));
    expect(attempts.map(outcome).sort()).toEqual(["CONFLICT changed_meanwhile", "allowed"]);
    expect(await rolesOf(c, desk.memberId)).toHaveLength(1);
  });
  test("ownership can be shared and taken back, but the last owner stays", async () => {
    const c = await clinic();
    const partner = await member(c, "admin");
    const me = await memberIdOf(c, c.owner);
    expect(await setRoles(c, c.owner, partner.memberId, [role(c, "owner")])).toBe("allowed");
    // Both step back from the other's page at the same moment.
    const [mine, theirs] = [await find(c, me), await find(c, partner.memberId)];
    const both = await Promise.all([
      setMemberRoles(db, partner, c.id, me, { version: mine.version, roles: [role(c, "admin")] }),
      setMemberRoles(db, c.owner, c.id, partner.memberId, { version: theirs.version, roles: [role(c, "admin")] }),
    ]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    const owners = await admin.query("select 1 from member_role_assignments where role_id = $1", [c.roles.owner]);
    expect(owners.rowCount).toBe(1);
  });
});

describe("escalation is refused", () => {
  let c: Clinic, other: Clinic;
  let boss: Awaited<ReturnType<typeof member>>, manager: typeof boss, desk: typeof boss;
  beforeAll(async () => {
    [c, other] = await Promise.all([clinic(), clinic()]);
    [boss, manager, desk] = await Promise.all([member(c, "admin"), member(c, "manager", c.mainBranch), member(c, "receptionist", c.mainBranch)]);
  });
  const deskRoles = () => role(c, "receptionist", c.mainBranch);

  test("for people without the permission, for every action", async () => {
    const { version } = await find(c, manager.memberId);
    for (const who of [desk, other.owner]) {
      expect(outcome(await setMemberRoles(db, who, c.id, manager.memberId, { version, roles: [deskRoles()] }))).toBe("FORBIDDEN not_allowed");
      expect(outcome(await suspendMember(db, who, c.id, manager.memberId))).toBe("FORBIDDEN not_allowed");
      expect(outcome(await reactivateMember(db, who, c.id, manager.memberId))).toBe("FORBIDDEN not_allowed");
      expect(await listGrantableRoles(db, who, c.id)).toEqual([]);
    }
  });
  test("for more than one's own access, by role and by scope", async () => {
    const beyond = "FORBIDDEN beyond_own_access";
    expect(await setRoles(c, boss, desk.memberId, [deskRoles(), role(c, "owner")])).toBe(beyond);
    expect(await setRoles(c, manager, desk.memberId, [deskRoles(), role(c, "admin", c.mainBranch)])).toBe(beyond);
    expect(await setRoles(c, manager, desk.memberId, [deskRoles(), role(c, "receptionist", c.secondBranch)])).toBe(beyond);
    expect(await setRoles(c, manager, desk.memberId, [deskRoles(), role(c, "receptionist")])).toBe(beyond);
    // Taking away counts too, and a refused change leaves nothing half done.
    expect(await setRoles(c, boss, await memberIdOf(c, c.owner), [role(c, "admin")])).toBe(beyond);
    expect(await setRoles(c, manager, boss.memberId, [role(c, "receptionist", c.mainBranch)])).toBe(beyond);
    expect(await rolesOf(c, boss.memberId)).toEqual([["Admin", null]]);
    expect(await rolesOf(c, desk.memberId)).toEqual([["Resepsionis", "Main"]]);
  });
  test("but a branch manager can add to someone else's roles within their branch", async () => {
    const elsewhere = await member(c, "finance");
    expect(await setRoles(c, manager, elsewhere.memberId, [role(c, "finance"), role(c, "therapist", c.mainBranch)])).toBe("allowed");
    const seen = (await find(c, elsewhere.memberId, manager)).roles.map((r) => [r.role, r.removable]);
    expect(seen).toEqual([["Keuangan", false], ["Terapis", true]]);
  });
  test("for one's own roles and status", async () => {
    expect(await setRoles(c, boss, boss.memberId, [role(c, "manager")])).toBe("FORBIDDEN own_access");
    expect(outcome(await suspendMember(db, c.owner, c.id, await memberIdOf(c, c.owner)))).toBe("FORBIDDEN own_access");
  });
  test("for suspending an owner without being one, or anyone as a branch manager", async () => {
    expect(outcome(await suspendMember(db, boss, c.id, await memberIdOf(c, c.owner)))).toBe("FORBIDDEN owner_only");
    expect(outcome(await suspendMember(db, manager, c.id, desk.memberId))).toBe("FORBIDDEN not_allowed");
  });
  test("for members, roles and branches of another clinic", async () => {
    const theirs = await member(other, "receptionist");
    const { version } = await find(other, theirs.memberId);
    for (const id of [theirs.memberId, randomUUID(), "x' or true --"]) {
      expect(outcome(await setMemberRoles(db, c.owner, c.id, id, { version, roles: [deskRoles()] }))).toBe("NOT_FOUND not_found");
      expect(outcome(await suspendMember(db, c.owner, c.id, id))).toBe("NOT_FOUND not_found");
    }
    expect(await setRoles(c, c.owner, desk.memberId, [role(other, "receptionist")])).toBe("FORBIDDEN beyond_own_access");
    expect(await setRoles(c, c.owner, desk.memberId, [role(c, "receptionist", other.mainBranch)])).toMatch(/^CONFLICT/);
  });
  test("and nobody is offered what would be refused", async () => {
    const offered = async (who: Who) => Object.fromEntries((await listGrantableRoles(db, who, c.id)).map((r) => [r.name, [r.wholeClinic, r.branches.map((b) => b.name)]]));
    const all = [true, ["Main", "Second"]];
    expect(await offered(c.owner)).toEqual({ Admin: all, Keuangan: all, Manajer: all, Pemasaran: all, Pemilik: [true, []], Resepsionis: all, Terapis: all });
    expect(Object.keys(await offered(boss))).not.toContain("Pemilik");
    const own = [false, ["Main"]];
    expect(await offered(manager)).toEqual({ Keuangan: own, Manajer: own, Pemasaran: own, Resepsionis: own, Terapis: own });
  });
});

test("suspending ends access at once and keeps the roles for a return", async () => {
  const c = await clinic();
  const desk = await member(c, "receptionist", c.mainBranch);
  const { slug } = (await admin.query("select slug from organizations where id = $1", [c.id])).rows[0];
  expect(await getWorkspace(db, desk, slug)).toBeDefined();
  expect(outcome(await suspendMember(db, c.owner, c.id, desk.memberId))).toBe("allowed");
  expect(await getWorkspace(db, desk, slug)).toBeUndefined();
  expect(outcome(await suspendMember(db, c.owner, c.id, desk.memberId))).toBe("CONFLICT changed_meanwhile");
  expect((await find(c, desk.memberId, c.owner, "suspended")).roles).toHaveLength(1);
  expect(await find(c, desk.memberId)).toBeUndefined();
  expect(outcome(await reactivateMember(db, c.owner, c.id, desk.memberId))).toBe("allowed");
  expect((await getWorkspace(db, desk, slug))!.access).toEqual([{ role: "Resepsionis", branch: "Main", resting: false }]);
});

test("a role limited to an archived branch rests until the branch is restored", async () => {
  const c = await clinic();
  const [manager, both] = [await member(c, "manager", c.secondBranch), await member(c, "manager", c.secondBranch)];
  expect(await setRoles(c, c.owner, both.memberId, [role(c, "manager", c.secondBranch), role(c, "receptionist", c.mainBranch)])).toBe("allowed");
  const { slug } = (await admin.query("select slug from organizations where id = $1", [c.id])).rows[0];
  const workspace = async (who: Who) => (await getWorkspace(db, who, slug))!;
  expect([(await workspace(manager)).canSomewhere("members.manage"), (await workspace(manager)).can("members.manage")]).toEqual([true, false]);

  await setArchived(c, c.secondBranch, true);
  expect(await workspace(manager)).toMatchObject({ withoutAccess: true, branches: [] });
  expect(await list(c, manager)).toEqual({ items: [], next: null });
  // Someone with another role keeps that one, and only that one.
  expect((await workspace(both)).canSomewhere("members.manage")).toBe(false);
  expect((await workspace(both)).access).toEqual([{ role: "Manajer", branch: "Second", resting: true }, { role: "Resepsionis", branch: "Main", resting: false }]);
  // Nobody gets a new role there, and changing other roles leaves the resting one in place.
  const desk = await member(c, "receptionist");
  expect(await setRoles(c, c.owner, desk.memberId, [role(c, "therapist", c.secondBranch)])).toBe("CONFLICT branch_archived");
  expect((await listGrantableRoles(db, c.owner, c.id)).flatMap((r) => r.branches.map((b) => b.name))).not.toContain("Second");
  expect(await setRoles(c, c.owner, both.memberId, [role(c, "manager", c.secondBranch)])).toBe("allowed");

  await setArchived(c, c.secondBranch, false);
  for (const who of [manager, both]) expect((await workspace(who)).canSomewhere("members.manage")).toBe(true);
});
