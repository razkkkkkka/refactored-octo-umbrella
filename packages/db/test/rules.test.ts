import { sql } from "kysely";
import { describe, expect, test } from "vitest";
import type { Identity } from "../src/index";
import { admin, clinic, createOrganization, db, invitationToken, member, memberIdOf, person, refusal, type Clinic } from "./fixtures";

describe("creating a clinic", () => {
  test("gives a first branch, seven roles and an owner", async () => {
    const c = await clinic();
    expect(Object.keys(c.roles).sort()).toEqual(["admin", "finance", "manager", "marketing", "owner", "receptionist", "therapist"]);
  });
  test("leaves nothing behind when it fails", async () => {
    const who = await person();
    const slug = `t-${crypto.randomUUID().slice(0, 13)}`;
    expect(await refusal(db.withUser(who, (tx) =>
      sql`select app.create_organization('Clinic', ${slug}, 'IDR', 'id', 'Main', 'MAIN', 'Asia/Atlantis')`.execute(tx)))).toBe("BC003");
    expect((await admin.query("select 1 from organizations where slug = $1", [slug])).rowCount).toBe(0);
  });
  test("needs a verified email, a free address and a name we do not use ourselves", async () => {
    const [unverified, who] = await Promise.all([person({ verified: false }), person()]);
    expect(await refusal(db.withUser(unverified, (tx) => createOrganization(tx, "t-unverified")))).toBe("42501");
    expect(await refusal(db.withUser(who, (tx) => createOrganization(tx, "platform")))).toBe("23514");
    const slug = `t-${crypto.randomUUID().slice(0, 13)}`;
    expect(await refusal(db.withUser(who, (tx) => createOrganization(tx, slug)))).toBe("allowed");
    expect(await refusal(db.withUser(who, (tx) => createOrganization(tx, slug)))).toBe("23505");
  });
});

describe("the last owner", () => {
  const suspend = (who: Identity, id: string) =>
    db.withUser(who, (tx) => tx.updateTable("organization_members").set({ status: "suspended" }).where("id", "=", id).execute());
  test("cannot be suspended or lose the role, even by the database owner", async () => {
    const c = await clinic();
    const id = await memberIdOf(c, c.owner);
    expect(await refusal(admin.query("update organization_members set status = 'suspended' where id = $1", [id]))).toBe("BC001");
    expect(await refusal(admin.query("delete from member_role_assignments where member_id = $1", [id]))).toBe("BC001");
  });
  test("two owners suspending each other at the same moment leaves one", async () => {
    for (let round = 0; round < 10; round++) {
      const c = await clinic();
      const second = await member(c, "owner");
      const first = await memberIdOf(c, c.owner);
      const outcome = await Promise.all([refusal(suspend(c.owner, second.memberId)), refusal(suspend(second, first))]);
      // Refused by the rule, not because the two requests blocked each other.
      expect(outcome).not.toContain("40P01");
      const { rows } = await admin.query("select count(*)::int as n from organization_members where organization_id = $1 and status = 'active'", [c.id]);
      expect(rows[0].n).toBe(1);
    }
  });
});

test("the last active branch cannot be archived, even by simultaneous requests", async () => {
  for (let round = 0; round < 10; round++) {
    const c = await clinic();
    const archive = (id: string) => refusal(db.withUser(c.owner, (tx) => tx.updateTable("branches").set({ archived_at: new Date() }).where("id", "=", id).execute()));
    const outcome = await Promise.all([archive(c.mainBranch), archive(c.secondBranch)]);
    expect(outcome.sort()).toEqual(["BC002", "allowed"]);
  }
});

describe("invitations", () => {
  const invite = async (c: Clinic, email: string) => {
    const { hash } = invitationToken();
    await db.withUser(c.owner, (tx) => tx.insertInto("invitations").values({
      organization_id: c.id, email, token_hash: hash, role_id: c.roles.receptionist, branch_id: c.mainBranch, invited_by: c.owner.userId }).execute());
    return hash;
  };
  const accept = (who: Identity, hash: Buffer) => refusal(db.withUser(who, (tx) => sql`select app.accept_invitation(${hash})`.execute(tx)));

  test("work once, for the invited person only", async () => {
    const [c, guest, other] = await Promise.all([clinic(), person(), person()]);
    const hash = await invite(c, guest.email);
    expect(await accept(other, hash)).toBe("BC004");
    expect(await accept(guest, hash)).toBe("allowed");
    expect(await accept(guest, hash)).toBe("BC004");
    const seen = await db.withUser(guest, (tx) => tx.selectFrom("member_role_assignments").select(["role_id", "branch_id"]).where("organization_id", "=", c.id).where("role_id", "=", c.roles.receptionist).execute());
    expect(seen).toEqual([{ role_id: c.roles.receptionist, branch_id: c.mainBranch }]);
  });
  test("stop working when expired, revoked, unverified or unknown", async () => {
    const [c, a, b, unverified] = await Promise.all([clinic(), person(), person(), person({ verified: false })]);
    const [expired, revoked, early] = [await invite(c, a.email), await invite(c, b.email), await invite(c, unverified.email)];
    await admin.query("update invitations set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where token_hash = $1", [expired]);
    await db.withUser(c.owner, (tx) => tx.updateTable("invitations").set({ revoked_at: new Date() }).where("email", "=", b.email).execute());
    expect(await accept(a, expired)).toBe("BC004");
    expect(await accept(b, revoked)).toBe("BC004");
    expect(await accept(unverified, early)).toBe("BC004");
    expect(await accept(a, invitationToken().hash)).toBe("BC004");
  });
  test("do not bring back someone who was suspended", async () => {
    const c = await clinic();
    const gone = await member(c, "receptionist");
    await admin.query("update organization_members set status = 'suspended' where id = $1", [gone.memberId]);
    expect(await accept(gone, await invite(c, gone.email))).toBe("BC004");
  });
});

test("an invitation that can still be accepted always has a role", async () => {
  const c = await clinic();
  await db.withUser(c.owner, (tx) => tx.insertInto("invitations").values({
    organization_id: c.id, email: "someone@example.test", token_hash: invitationToken().hash, role_id: c.roles.receptionist, invited_by: c.owner.userId }).execute());
  expect(await refusal(admin.query("update invitations set role_id = null where organization_id = $1", [c.id]))).toBe("23514");
  await admin.query("update invitations set revoked_at = now() where organization_id = $1", [c.id]);
  expect(await refusal(admin.query("update invitations set role_id = null where organization_id = $1", [c.id]))).toBe("allowed");
});

describe("the activity log", () => {
  test("records who changed what, and hides personal details", async () => {
    const c = await clinic();
    await db.withUser({ ...c.owner, requestId: "req-1" }, (tx) =>
      tx.updateTable("branches").set({ name: "Kemang", phone: "+6281200000000" }).where("id", "=", c.mainBranch).execute());
    const entries = await db.withUser(c.owner, (tx) => tx.selectFrom("audit_logs").selectAll().where("request_id", "=", "req-1").execute());
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      actor_type: "user", actor_id: c.owner.userId, action: "branches.update", branch_id: c.mainBranch,
      changes: { name: { from: "Main", to: "Kemang" }, phone: "[personal]" } });
    expect(JSON.stringify(entries)).not.toContain("+62812");
  });
  test("covers every table whose changes must be traceable", async () => {
    const { rows } = await admin.query("select tgrelid::regclass::text as name from pg_trigger where tgname = 'audit' order by 1");
    expect(rows.map((r) => r.name)).toEqual(["branches", "invitations", "member_role_assignments", "organization_members", "organizations", "role_permissions", "roles"]);
  });
  test("cannot be edited by anyone, and is visible only with permission", async () => {
    const c = await clinic();
    const desk = await member(c, "receptionist");
    expect(await db.withUser(desk, (tx) => tx.selectFrom("audit_logs").select("id").execute())).toEqual([]);
    expect(await refusal(db.withUser(c.owner, (tx) => tx.deleteFrom("audit_logs").execute()))).toBe("42501");
    expect(await refusal(admin.query("delete from audit_logs where organization_id = $1", [c.id]))).toBe("42501");
    expect(await refusal(admin.query("truncate audit_logs"))).toBe("42501");
  });
});
