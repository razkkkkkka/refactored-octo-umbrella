import { beforeAll, describe, expect, test } from "vitest";
import type { Identity } from "../src/index";
import { admin, clinic, db, invitationToken, member, memberIdOf, refusal, type Clinic } from "./fixtures";

let c: Clinic;
let adminUser: Awaited<ReturnType<typeof member>>;
let manager: Awaited<ReturnType<typeof member>>;
let receptionist: Awaited<ReturnType<typeof member>>;

beforeAll(async () => {
  c = await clinic();
  [adminUser, manager, receptionist] = await Promise.all([
    member(c, "admin"), member(c, "manager", c.mainBranch), member(c, "receptionist", c.mainBranch)]);
});

const assign = (who: Identity, member_id: string, role: keyof Clinic["roles"], branch_id: string | null) =>
  refusal(db.withUser(who, (tx) => tx.insertInto("member_role_assignments").values({ organization_id: c.id, member_id, role_id: c.roles[role], branch_id }).execute()));
const invite = (who: Identity, role: keyof Clinic["roles"], branch_id: string | null, as = who.userId) =>
  refusal(db.withUser(who, (tx) => tx.insertInto("invitations").values({
    organization_id: c.id, email: `${crypto.randomUUID()}@example.test`, token_hash: invitationToken().hash,
    role_id: c.roles[role], branch_id, invited_by: as }).execute()));

describe("nobody can give more access than they have", () => {
  test("a receptionist cannot invite or assign at all", async () => {
    expect(await invite(receptionist, "receptionist", c.mainBranch)).toBe("42501");
    expect(await assign(receptionist, manager.memberId, "receptionist", c.mainBranch)).toBe("42501");
  });
  test("a branch manager can invite to their branch only", async () => {
    expect(await invite(manager, "receptionist", c.mainBranch)).toBe("allowed");
    expect(await invite(manager, "receptionist", c.secondBranch)).toBe("42501");
    expect(await invite(manager, "receptionist", null)).toBe("42501");
  });
  test("a branch manager cannot hand out a stronger role", async () => {
    expect(await invite(manager, "admin", c.mainBranch)).toBe("42501");
    expect(await assign(manager, receptionist.memberId, "admin", c.mainBranch)).toBe("42501");
  });
  test("only an owner can make an owner, and only for the whole clinic", async () => {
    expect(await assign(adminUser, manager.memberId, "owner", null)).toBe("42501");
    expect(await invite(adminUser, "owner", null)).toBe("42501");
    expect(await invite(c.owner, "owner", c.mainBranch)).toBe("42501");
    expect(await invite(c.owner, "owner", null)).toBe("allowed");
  });
  test("nobody can change their own roles", async () => {
    expect(await assign(adminUser, adminUser.memberId, "manager", null)).toBe("42501");
    expect(await assign(c.owner, await memberIdOf(c, c.owner), "admin", null)).toBe("42501");
    const removed = await db.withUser(adminUser, (tx) => tx.deleteFrom("member_role_assignments").where("member_id", "=", adminUser.memberId).executeTakeFirst());
    expect(removed.numDeletedRows).toBe(0n);
  });
  test("an invitation cannot be sent in someone else's name", async () => {
    expect(await invite(adminUser, "receptionist", null, c.owner.userId)).toBe("42501");
  });
});

describe("roles", () => {
  test("a role cannot be given a permission its editor lacks", async () => {
    const { rows } = await admin.query("insert into roles (organization_id, name) values ($1, 'Role editor') returning id", [c.id]);
    await admin.query("insert into role_permissions values ($1, $2, 'roles.manage'), ($1, $2, 'members.read')", [c.id, rows[0].id]);
    const editor = await member({ ...c, roles: { ...c.roles, receptionist: rows[0].id } }, "receptionist");
    const add = (permission_key: string) => refusal(db.withUser(editor, (tx) =>
      tx.insertInto("role_permissions").values({ organization_id: c.id, role_id: c.roles.marketing, permission_key }).execute()));
    expect(await add("audit.read")).toBe("42501");
    expect(await add("roles.manage")).toBe("allowed");
  });
  test("the Owner role cannot be changed, even by an owner", async () => {
    const done = await db.withUser(c.owner, async (tx) => [
      (await tx.deleteFrom("role_permissions").where("role_id", "=", c.roles.owner).executeTakeFirst()).numDeletedRows,
      (await tx.updateTable("roles").set({ name: "Boss" }).where("id", "=", c.roles.owner).executeTakeFirst()).numUpdatedRows,
      (await tx.deleteFrom("roles").where("id", "=", c.roles.owner).executeTakeFirst()).numDeletedRows,
    ]);
    expect(done).toEqual([0n, 0n, 0n]);
  });
  test("a role in use cannot be deleted", async () => {
    const { rows } = await admin.query("insert into roles (organization_id, name) values ($1, 'In use') returning id", [c.id]);
    await member({ ...c, roles: { ...c.roles, receptionist: rows[0].id } }, "receptionist");
    expect(await refusal(db.withUser(c.owner, (tx) => tx.deleteFrom("roles").where("id", "=", rows[0].id).execute()))).toBe("23503");
  });
});

describe("suspension", () => {
  const suspend = (who: Identity, id: string) =>
    db.withUser(who, (tx) => tx.updateTable("organization_members").set({ status: "suspended" }).where("id", "=", id).executeTakeFirst()).then((r) => r.numUpdatedRows);
  test("an admin cannot suspend an owner or themselves; a branch manager cannot suspend anyone", async () => {
    expect(await suspend(adminUser, await memberIdOf(c, c.owner))).toBe(0n);
    expect(await suspend(adminUser, adminUser.memberId)).toBe(0n);
    expect(await suspend(manager, receptionist.memberId)).toBe(0n);
  });
  test("it also cancels the person's open invitations", async () => {
    const temp = await member(c, "admin");
    expect(await invite(temp, "receptionist", null)).toBe("allowed");
    expect(await suspend(adminUser, temp.memberId)).toBe(1n);
    const { rows } = await admin.query("select revoked_at from invitations where invited_by = $1", [temp.userId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].revoked_at).not.toBeNull();
  });
});

test("identifiers and ownership columns cannot be updated", async () => {
  const other = await clinic();
  expect(await refusal(db.withUser(c.owner, (tx) => tx.updateTable("branches").set({ organization_id: other.id }).where("id", "=", c.mainBranch).execute()))).toBe("42501");
  expect(await refusal(db.withUser(c.owner, (tx) => tx.updateTable("organizations").set({ status: "closed" }).where("id", "=", c.id).execute()))).toBe("42501");
  expect(await refusal(db.withUser(c.owner, (tx) => tx.selectFrom("invitations").select("token_hash").execute()))).toBe("42501");
});
