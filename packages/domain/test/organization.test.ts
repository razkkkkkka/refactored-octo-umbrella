import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { admin, clinic, db, member, person } from "../../db/test/fixtures";
import { createOrganization, getWorkspace, listMyOrganizations, updateOrganization } from "../src/index";

const input = (over: object = {}) => ({ name: "Klinik Ayu", address: `t-${randomBytes(8).toString("hex")}`, branchName: "Menteng", timezone: "Asia/Jakarta", ...over });
const slugOf = async (id: string) => (await admin.query("select slug from organizations where id = $1", [id])).rows[0].slug as string;

test("creating a clinic gives its creator full access to it and its first branch", async () => {
  const who = await person();
  const data = input();
  expect(await createOrganization(db, who, "id", data)).toEqual({ ok: true, data: { slug: data.address } });
  const w = (await getWorkspace(db, who, data.address))!;
  expect(w).toMatchObject({ name: "Klinik Ayu", access: [{ role: "Pemilik", branch: null }], secondFactorRequired: false });
  expect(w.branches.map((b) => [b.name, b.timezone])).toEqual([["Menteng", "Asia/Jakarta"]]);
  expect(w.can("organization.manage")).toBe(true);
  expect(await listMyOrganizations(db, who)).toEqual([{ slug: data.address, name: "Klinik Ayu" }]);
});

test("an address in use or reserved is refused on its field, and nothing is left behind", async () => {
  const [first, who] = [await person(), await person()];
  const taken = input();
  await createOrganization(db, first, "id", taken);
  for (const address of [taken.address, "sign-in"]) {
    expect(await createOrganization(db, who, "id", input({ address }))).toMatchObject({ ok: false, error: { code: "CONFLICT", fields: { address: "address_taken" } } });
  }
  expect(await listMyOrganizations(db, who)).toEqual([]);
});

test("wrong input is explained per field", async () => {
  const who = await person();
  expect(await createOrganization(db, who, "id", { name: "K", address: "a--b", branchName: " ", timezone: "Europe/Paris" })).toMatchObject({
    ok: false,
    error: { fields: { name: "too_short", address: "address_format", branchName: "required", timezone: "invalid_value" } },
  });
});

test("people without a confirmed email, or who still owe their second factor, cannot create a clinic", async () => {
  expect(await createOrganization(db, await person({ verified: false }), "id", input())).toMatchObject({ error: { code: "FORBIDDEN" } });
  const who = await person();
  await admin.query("insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret) values (gen_random_uuid(), $1, 'totp', 'verified', now(), now(), 'x')", [who.userId]);
  expect(await createOrganization(db, who, "id", input())).toMatchObject({ error: { code: "FORBIDDEN" } });
  expect(await createOrganization(db, { ...who, aal: "aal2" }, "id", input())).toMatchObject({ ok: true });
});

test("a clinic is invisible to strangers, suspended members and when it is closed", async () => {
  const c = await clinic();
  const slug = await slugOf(c.id);
  const colleague = await member(c, "receptionist", c.mainBranch);
  expect(await getWorkspace(db, colleague, slug)).toMatchObject({ access: [{ role: "Resepsionis", branch: "Main" }] });
  expect(await getWorkspace(db, await person(), slug)).toBeUndefined();
  await admin.query("update organization_members set status = 'suspended' where id = $1", [colleague.memberId]);
  expect([await getWorkspace(db, colleague, slug), await listMyOrganizations(db, colleague)]).toEqual([undefined, []]);
  await admin.query("update organizations set status = 'closed' where id = $1", [c.id]);
  expect([await getWorkspace(db, c.owner, slug), await listMyOrganizations(db, c.owner)]).toEqual([undefined, []]);
});

test("a clinic that requires two-factor shows only its name without it", async () => {
  const c = await clinic();
  await admin.query("update organizations set require_mfa = true where id = $1", [c.id]);
  const slug = await slugOf(c.id);
  const without = (await getWorkspace(db, c.owner, slug))!;
  expect(without).toMatchObject({ name: "Test Clinic", secondFactorRequired: true, branches: [], access: [] });
  expect(without.can("members.read")).toBe(false);
  expect((await getWorkspace(db, { ...c.owner, aal: "aal2" }, slug))!.branches).toHaveLength(2);
});

test("only people who manage the clinic can change it, only their own, and not over someone else's change", async () => {
  const [a, b] = [await clinic(), await clinic()];
  const slug = await slugOf(a.id);
  const { version } = (await getWorkspace(db, a.owner, slug))!;
  const change = { name: "Baru", version };
  expect(await updateOrganization(db, await member(a, "manager"), a.id, change)).toMatchObject({ error: { code: "FORBIDDEN" } });
  expect(await updateOrganization(db, b.owner, a.id, change)).toMatchObject({ error: { code: "FORBIDDEN" } });
  expect(await updateOrganization(db, a.owner, a.id, change)).toEqual({ ok: true, data: null });
  expect(await updateOrganization(db, a.owner, a.id, { ...change, name: "Terlambat" })).toMatchObject({ error: { code: "CONFLICT", reason: "changed_meanwhile" } });
  expect((await getWorkspace(db, a.owner, slug))!.name).toBe("Baru");
});
