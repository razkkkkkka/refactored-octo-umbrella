import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { admin, clinic, db, member, person, refusal, type Clinic } from "../../db/test/fixtures";
import {
  acceptInvitation, archiveBranch, inviteMember, isInvited, listBranches, listGrantableRoles, listInvitations, listMembers, previewInvitation, resendInvitation, restoreBranch, revokeInvitation, suspendMember,
  type Result, type SentInvitation,
} from "../src/index";

type Who = Clinic["owner"];
const newEmail = () => `${randomUUID()}@example.test`;
const outcome = (r: Result<unknown>) => (r.ok ? "allowed" : `${r.error.code} ${r.error.reason}`);
const invite = (c: Clinic, who: Who, email: string, role: keyof Clinic["roles"] = "receptionist", branchId: string | null = null) =>
  inviteMember(db, who, c.id, { email, roleId: c.roles[role], branchId });
const sent = (r: Result<SentInvitation>) => {
  if (!r.ok) throw new Error(outcome(r));
  return r.data;
};
const open = async (c: Clinic, who: Who = c.owner, search = "") => (await listInvitations(db, who, c.id, { search })).items;
const expire = (email: string) => admin.query("update invitations set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where email = $1", [email]);
const notValid = "NOT_FOUND invitation_not_valid";

test("an invitation leads its receiver, and nobody else, into the clinic, once", async () => {
  const [c, guest, other] = await Promise.all([clinic(), person(), person()]);
  const { email, token } = sent(await invite(c, c.owner, ` ${guest.email.toUpperCase()} `, "receptionist", c.mainBranch));
  expect(email).toBe(guest.email);
  expect(await open(c)).toMatchObject([{ email, role: "Resepsionis", branch: "Main", invitedBy: "Test Person", expired: false, manageable: true }]);
  // The database never learned the token itself.
  expect(JSON.stringify((await admin.query("select * from invitations where email = $1", [email])).rows)).not.toContain(token);

  expect(await previewInvitation(db, other, token)).toBeUndefined();
  expect(outcome(await acceptInvitation(db, other, token))).toBe(notValid);
  expect(await previewInvitation(db, guest, token)).toEqual({ clinic: "Test Clinic", role: "Resepsionis", branch: "Main" });
  const { slug } = (await admin.query("select slug from organizations where id = $1", [c.id])).rows[0];
  expect(await acceptInvitation(db, guest, token)).toEqual({ ok: true, data: { slug } });
  expect(outcome(await acceptInvitation(db, guest, token))).toBe(notValid);
  expect(await previewInvitation(db, guest, token)).toBeUndefined();
  expect(await open(c)).toEqual([]);
  expect((await listMembers(db, c.owner, c.id, { status: "active", search: guest.email })).items).toHaveLength(1);
});

test("a link that is unknown, cancelled, expired or meant for a suspended person gives one and the same answer", async () => {
  const c = await clinic();
  const [a, b, gone] = [await person(), await person(), await member(c, "receptionist")];
  const cancelled = sent(await invite(c, c.owner, a.email)).token;
  expect(outcome(await revokeInvitation(db, c.owner, c.id, (await open(c))[0]!.id))).toBe("allowed");
  const expired = sent(await invite(c, c.owner, b.email)).token;
  await expire(b.email);
  await admin.query("delete from member_role_assignments where member_id = $1", [gone.memberId]);
  await admin.query("delete from organization_members where id = $1", [gone.memberId]);
  const late = sent(await invite(c, c.owner, gone.email)).token;
  await admin.query("insert into organization_members (organization_id, user_id, status) values ($1, $2, 'suspended')", [c.id, gone.userId]);
  for (const [who, token] of [[a, cancelled], [b, expired], [gone, late], [a, "A".repeat(43)], [a, ""], [a, "x' or true --"]] as const) {
    expect(await previewInvitation(db, who, token)).toBeUndefined();
    expect(outcome(await acceptInvitation(db, who, token))).toBe(notValid);
  }
});

test("an address can be invited once at a time, again after expiry, and not at all when it belongs to a member", async () => {
  const c = await clinic();
  const [email, manager] = [newEmail(), await member(c, "manager", c.mainBranch)];
  sent(await invite(c, c.owner, email, "receptionist", c.secondBranch));
  const field = (reason: string) => ({ ok: false, error: { code: "CONFLICT", reason: "check_fields", fields: { email: reason } } });
  expect(await invite(c, c.owner, email)).toEqual(field("already_invited"));
  await expire(email);
  expect((await open(c))[0]).toMatchObject({ expired: true });
  // Also for someone who could not have cancelled the expired one.
  sent(await invite(c, manager, email, "receptionist", c.mainBranch));
  expect(await open(c)).toMatchObject([{ branch: "Main", expired: false }]);
  const desk = await member(c, "receptionist");
  expect(await invite(c, manager, desk.email, "receptionist", c.mainBranch)).toEqual(field("already_member"));
  await suspendMember(db, c.owner, c.id, desk.memberId);
  expect(await invite(c, c.owner, desk.email)).toEqual(field("already_member"));
  expect(await inviteMember(db, c.owner, c.id, { email: "ayu@", roleId: "", branchId: null })).toMatchObject({ error: { code: "VALIDATION", fields: { email: "email_invalid", roleId: "required" } } });
});

test("resending replaces the link and starts the seven days again", async () => {
  const [c, guest] = [await clinic(), await person()];
  const first = sent(await invite(c, c.owner, guest.email, "therapist", c.mainBranch));
  await expire(guest.email);
  const { id } = (await open(c))[0]!;
  const twice = await Promise.all([resendInvitation(db, c.owner, c.id, id), resendInvitation(db, c.owner, c.id, id)]);
  expect(twice.map(outcome).sort()).toEqual(["CONFLICT changed_meanwhile", "allowed"]);
  const second = sent(twice.find((r) => r.ok)!);
  const [renewed, ...rest] = await open(c);
  expect(rest).toEqual([]);
  expect(renewed).toMatchObject({ role: "Terapis", branch: "Main", expired: false });
  expect(renewed!.expiresAt.getTime() - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
  expect(outcome(await acceptInvitation(db, guest, first.token))).toBe(notValid);
  expect(outcome(await acceptInvitation(db, guest, second.token))).toBe("allowed");
  expect(outcome(await resendInvitation(db, c.owner, c.id, renewed!.id))).toBe("CONFLICT changed_meanwhile");
});

describe("who may invite", () => {
  let c: Clinic, other: Clinic, boss: Who, manager: Who, desk: Who;
  beforeAll(async () => {
    [c, other] = await Promise.all([clinic(), clinic()]);
    [boss, manager, desk] = await Promise.all([member(c, "admin"), member(c, "manager", c.mainBranch), member(c, "receptionist")]);
  });
  test("nobody hands out more than they have", async () => {
    const attempt = async (...[who, role, branch]: [Who, keyof Clinic["roles"], string | null]) => outcome(await invite(c, who, newEmail(), role, branch));
    expect(await attempt(desk, "receptionist", null)).toBe("FORBIDDEN not_allowed");
    expect(await attempt(other.owner, "receptionist", null)).toBe("FORBIDDEN not_allowed");
    const beyond = "FORBIDDEN beyond_own_access";
    expect(await attempt(boss, "owner", null)).toBe(beyond);
    expect(await attempt(manager, "admin", c.mainBranch)).toBe(beyond);
    expect(await attempt(manager, "receptionist", c.secondBranch)).toBe(beyond);
    expect(await attempt(manager, "receptionist", null)).toBe(beyond);
    expect(await attempt(manager, "receptionist", c.mainBranch)).toBe("allowed");
    expect(await attempt(c.owner, "owner", null)).toBe("allowed");
  });
  test("roles and branches of another clinic do not work", async () => {
    expect(outcome(await inviteMember(db, c.owner, c.id, { email: newEmail(), roleId: other.roles.receptionist, branchId: null }))).toBe("FORBIDDEN beyond_own_access");
    expect(outcome(await invite(c, c.owner, newEmail(), "receptionist", other.mainBranch))).toBe("NOT_FOUND reference_missing");
  });
  test("seeing, resending and cancelling follow the same limits", async () => {
    const [owners, second, main] = [newEmail(), newEmail(), newEmail()];
    sent(await invite(c, c.owner, owners, "owner"));
    sent(await invite(c, c.owner, second, "receptionist", c.secondBranch));
    sent(await invite(c, c.owner, main, "receptionist", c.mainBranch));
    const id = async (email: string) => (await open(c, c.owner, email))[0]!.id;
    const all = [owners, second, main];
    const sees = async (who: Who) => (await open(c, who)).map((i) => i.email).filter((e) => all.includes(e)).sort();
    expect(await sees(boss)).toEqual([...all].sort());
    expect(await sees(manager)).toEqual([main]);
    for (const who of [desk, other.owner]) expect(await open(c, who)).toEqual([]);
    expect((await open(c, boss, owners))[0]!.manageable).toBe(false);

    for (const change of [resendInvitation, revokeInvitation]) {
      expect(outcome(await change(db, desk, c.id, await id(main)))).toBe("FORBIDDEN not_allowed");
      expect(outcome(await change(db, boss, c.id, await id(owners)))).toBe("FORBIDDEN beyond_own_access");
      expect(outcome(await change(db, manager, c.id, await id(second)))).toBe("NOT_FOUND not_found");
      expect(outcome(await change(db, other.owner, other.id, await id(main)))).toBe("NOT_FOUND not_found");
      expect(outcome(await change(db, c.owner, c.id, "x' or true --"))).toBe("NOT_FOUND not_found");
      expect(outcome(await change(db, manager, c.id, await id(main)))).toBe("allowed");
    }
  });
  test("someone who runs two clinics sees and changes each one separately", async () => {
    const [first, second] = [await clinic(), await clinic()];
    const { rows } = await admin.query("insert into organization_members (organization_id, user_id) values ($1, $2) returning id", [second.id, first.owner.userId]);
    await admin.query("insert into member_role_assignments (organization_id, member_id, role_id) values ($1, $2, $3)", [second.id, rows[0].id, second.roles.owner]);
    const desk = await member(second, "receptionist");
    const email = newEmail();
    sent(await invite(second, first.owner, email));
    expect((await listMembers(db, first.owner, first.id, { status: "active", search: "" })).items).toHaveLength(1);
    expect((await listMembers(db, first.owner, second.id, { status: "active", search: "" })).items).toHaveLength(3);
    expect(await open(first)).toEqual([]);
    const [invitation] = await open(second, first.owner);
    expect(invitation!.email).toBe(email);
    expect((await listGrantableRoles(db, first.owner, first.id)).map((r) => r.id).sort()).toEqual(Object.values(first.roles).sort());
    for (const change of [resendInvitation, revokeInvitation]) expect(outcome(await change(db, first.owner, first.id, invitation!.id))).toBe("NOT_FOUND not_found");
    expect(outcome(await suspendMember(db, first.owner, first.id, desk.memberId))).toBe("NOT_FOUND not_found");
  });
  test("the list comes in pages, newest first", async () => {
    const [big, emails] = [await clinic(), Array.from({ length: 26 }, newEmail)];
    for (const email of emails) sent(await invite(big, big.owner, email));
    const first = await listInvitations(db, big.owner, big.id, { search: "" });
    const second = await listInvitations(db, big.owner, big.id, { search: "", after: first.next! });
    expect([...first.items, ...second.items].map((i) => i.email)).toEqual(emails.reverse());
    expect(second.next).toBeNull();
  });
});

describe("archiving a branch", () => {
  const change = async (c: Clinic, archived: boolean) => {
    const { version } = (await listBranches(db, c.owner, c.id, { archived: !archived, search: "" })).find((b) => b.id === c.secondBranch)!;
    return outcome(await (archived ? archiveBranch : restoreBranch)(db, c.owner, c.id, c.secondBranch, { version }));
  };
  test("cancels its open invitations for good and leaves the others alone", async () => {
    const [c, guest] = [await clinic(), await person()];
    const { token } = sent(await invite(c, c.owner, guest.email, "receptionist", c.secondBranch));
    const others = [newEmail(), newEmail()];
    sent(await invite(c, c.owner, others[0]!, "receptionist", c.mainBranch));
    sent(await invite(c, c.owner, others[1]!));
    expect(await change(c, true)).toBe("allowed");
    expect((await open(c)).map((i) => i.email).sort()).toEqual(others.sort());
    expect(outcome(await acceptInvitation(db, guest, token))).toBe(notValid);
    expect(outcome(await invite(c, c.owner, guest.email, "receptionist", c.secondBranch))).toBe("CONFLICT branch_archived");
    expect(await change(c, false)).toBe("allowed");
    expect(outcome(await acceptInvitation(db, guest, token))).toBe(notValid);
    expect(outcome(await invite(c, c.owner, guest.email, "receptionist", c.secondBranch))).toBe("allowed");
  });
  test("does not block someone who accepts at the same moment", async () => {
    for (let round = 0; round < 10; round++) {
      const [c, guest] = [await clinic(), await person()];
      const { token } = sent(await invite(c, c.owner, guest.email, "receptionist", c.secondBranch));
      const [archived, accepted] = await Promise.all([change(c, true), acceptInvitation(db, guest, token)]);
      expect(archived).toBe("allowed");
      expect(["allowed", notValid]).toContain(outcome(accepted));
    }
  });
  test("leaves no invitation open that was sent at the same moment", async () => {
    // Both orders, forced: an invitation still being written when archiving begins, and the other way round.
    const c = await clinic();
    const email = newEmail();
    const slow = await admin.connect();
    try {
      const insert = `insert into invitations (organization_id, email, token_hash, role_id, branch_id, invited_by) values ('${c.id}', $1::text, sha256(convert_to($1::text, 'UTF8')), '${c.roles.receptionist}', '${c.secondBranch}', '${c.owner.userId}')`;
      await slow.query("begin");
      await slow.query(insert, [email]);
      const archiving = change(c, true);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await slow.query("commit");
      expect(await archiving).toBe("allowed");
      expect(await open(c)).toEqual([]);

      expect(await change(c, false)).toBe("allowed");
      await slow.query("begin");
      await slow.query("update branches set archived_at = now() where id = $1", [c.secondBranch]);
      const inviting = refusal(admin.query(insert, [newEmail()]));
      await new Promise((resolve) => setTimeout(resolve, 300));
      await slow.query("commit");
      expect(await inviting).toBe("BC005");
    } finally {
      await slow.query("rollback");
      slow.release();
    }
  });
});

test("sign-up by invitation needs an open invitation and the address it was sent to", async () => {
  const [c, email] = [await clinic(), newEmail()];
  const { token } = sent(await invite(c, c.owner, email));
  expect(await isInvited(db, token, email)).toBe(true);
  expect(await isInvited(db, token, newEmail())).toBe(false);
  expect(await isInvited(db, "A".repeat(43), email)).toBe(false);
  expect(await isInvited(db, "", email)).toBe(false);
  await expire(email);
  expect(await isInvited(db, token, email)).toBe(false);
});
