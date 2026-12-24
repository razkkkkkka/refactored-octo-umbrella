import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { admin, clinic, db, member, type Clinic } from "../../db/test/fixtures";
import { archiveBranch, createBranch, listBranches, restoreBranch, updateBranch, type Branch } from "../src/index";

const input = (over: object = {}) => ({ name: "Kemang", code: "KMG", timezone: "Asia/Jakarta", phone: "", address: "", ...over });
const list = (c: Clinic, filter: { archived?: boolean; search?: string } = {}) => listBranches(db, c.owner, c.id, { archived: false, search: "", ...filter });
const get = async (c: Clinic, code: string, archived = false): Promise<Branch> => (await list(c, { archived })).find((b) => b.code === code)!;
const names = (branches: Branch[]) => branches.map((b) => b.name);

test("a branch is stored tidily: code in capitals, phone in international format, empty details as nothing", async () => {
  const c = await clinic();
  expect(await createBranch(db, c.owner, c.id, input({ name: " Kemang ", code: " kmg ", phone: "0812-3456 7890", address: " Jl. Kemang Raya 1\r\nJakarta " }))).toEqual({ ok: true, data: null });
  expect(await get(c, "KMG")).toMatchObject({ name: "Kemang", timezone: "Asia/Jakarta", phone: "+6281234567890", address: "Jl. Kemang Raya 1\nJakarta" });
  expect(await createBranch(db, c.owner, c.id, input({ code: "K2" }))).toMatchObject({ ok: true });
  expect(await get(c, "K2")).toMatchObject({ phone: null, address: null });
});

test("phone numbers are understood the way people type them", async () => {
  const c = await clinic();
  const cases = { "0812 3456 7890": "+6281234567890", "+62 (0)812 3456 7890": "+6281234567890", "62812.3456.7890": "+6281234567890", "0062 812 3456 7890": "+6281234567890", "(021) 555-0101": "+62215550101", "+65 6123 4567": "+6561234567" };
  for (const [typed, stored] of Object.entries(cases)) {
    const { version } = await get(c, "MAIN");
    expect(await updateBranch(db, c.owner, c.id, c.mainBranch, input({ code: "MAIN", phone: typed, version })), typed).toMatchObject({ ok: true });
    expect((await get(c, "MAIN")).phone, typed).toBe(stored);
  }
});

test("wrong input is explained per field", async () => {
  const c = await clinic();
  expect(await createBranch(db, c.owner, c.id, { name: " ", code: "K-1", timezone: "Europe/Paris", phone: "8123", address: "x".repeat(501) })).toMatchObject({
    ok: false,
    error: { code: "VALIDATION", fields: { name: "required", code: "code_format", timezone: "invalid_value", phone: "phone_invalid", address: "too_long" } },
  });
  expect(await list(c)).toHaveLength(2);
});

test("a code can be used once per clinic, also when its branch is archived, and freely in another clinic", async () => {
  const [a, b] = [await clinic(), await clinic()];
  const taken = { ok: false, error: { code: "CONFLICT", reason: "check_fields", fields: { code: "code_taken" } } };
  expect(await createBranch(db, a.owner, a.id, input({ code: "two" }))).toEqual(taken);
  expect(await updateBranch(db, a.owner, a.id, a.mainBranch, input({ code: "TWO", version: (await get(a, "MAIN")).version }))).toEqual(taken);
  await archiveBranch(db, a.owner, a.id, a.secondBranch, { version: (await get(a, "TWO")).version });
  expect(await createBranch(db, a.owner, a.id, input({ code: "TWO" }))).toEqual(taken);
  expect(await createBranch(db, a.owner, a.id, input())).toMatchObject({ ok: true });
  expect(await createBranch(db, b.owner, b.id, input())).toMatchObject({ ok: true });
});

test("search finds part of a name or code, whatever the capitals, and treats % and _ as text", async () => {
  const c = await clinic();
  await createBranch(db, c.owner, c.id, input({ name: "Diskon 50% Kuta" }));
  expect(names(await list(c, { search: " kuta " }))).toEqual(["Diskon 50% Kuta"]);
  expect(names(await list(c, { search: "tw" }))).toEqual(["Second"]);
  expect(names(await list(c, { search: "%" }))).toEqual(["Diskon 50% Kuta"]);
  expect(names(await list(c, { search: "_" }))).toEqual([]);
});

test("archiving moves a branch out of the active list, restoring brings it back, and the last one stays", async () => {
  const c = await clinic();
  expect(await archiveBranch(db, c.owner, c.id, c.secondBranch, { version: (await get(c, "TWO")).version })).toEqual({ ok: true, data: null });
  expect([names(await list(c)), names(await list(c, { archived: true }))]).toEqual([["Main"], ["Second"]]);
  expect(await archiveBranch(db, c.owner, c.id, c.mainBranch, { version: (await get(c, "MAIN")).version })).toMatchObject({ error: { code: "CONFLICT", reason: "last_branch" } });
  const archived = await get(c, "TWO", true);
  // An archived branch has to be restored before it can be edited.
  expect(await updateBranch(db, c.owner, c.id, c.secondBranch, input({ code: "TWO", version: archived.version }))).toMatchObject({ error: { code: "CONFLICT" } });
  expect(await restoreBranch(db, c.owner, c.id, c.secondBranch, { version: archived.version })).toEqual({ ok: true, data: null });
  expect(names(await list(c))).toEqual(["Main", "Second"]);
});

test("a change based on an outdated page is refused", async () => {
  const c = await clinic();
  const { version } = await get(c, "TWO");
  expect(await updateBranch(db, c.owner, c.id, c.secondBranch, input({ name: "Baru", code: "TWO", version }))).toMatchObject({ ok: true });
  const conflict = { error: { code: "CONFLICT", reason: "changed_meanwhile" } };
  expect(await updateBranch(db, c.owner, c.id, c.secondBranch, input({ name: "Terlambat", code: "TWO", version }))).toMatchObject(conflict);
  expect(await archiveBranch(db, c.owner, c.id, c.secondBranch, { version })).toMatchObject(conflict);
  expect(names(await list(c))).toEqual(["Baru", "Main"]);
});

describe("who may change branches", () => {
  let a: Clinic, b: Clinic;
  beforeAll(async () => {
    [a, b] = await Promise.all([clinic(), clinic()]);
  });
  const attempts = async (who: Clinic["owner"], organizationId: string, target: Clinic) => {
    const { version } = await get(target, "MAIN");
    return [
      await createBranch(db, who, organizationId, input()),
      await updateBranch(db, who, organizationId, target.mainBranch, input({ version })),
      await archiveBranch(db, who, organizationId, target.mainBranch, { version }),
      await restoreBranch(db, who, organizationId, target.mainBranch, { version }),
    ].map((r) => (r.ok ? "allowed" : r.error.code));
  };

  test("not a manager, a receptionist, or someone whose admin role covers one branch", async () => {
    for (const who of [await member(a, "manager"), await member(a, "receptionist"), await member(a, "admin", a.mainBranch)]) {
      expect(await attempts(who, a.id, a)).toEqual(Array(4).fill("FORBIDDEN"));
    }
    expect(await createBranch(db, await member(a, "admin"), a.id, input({ code: "ADM" }))).toMatchObject({ ok: true });
  });
  test("not another clinic's owner, with either clinic's identifier", async () => {
    expect(await attempts(b.owner, a.id, a)).toEqual(Array(4).fill("FORBIDDEN"));
    expect((await attempts(b.owner, b.id, a)).slice(1)).toEqual(Array(3).fill("NOT_FOUND"));
    expect(await listBranches(db, b.owner, a.id, { archived: false, search: "" })).toEqual([]);
    expect((await admin.query("select name, archived_at from branches where id = $1", [a.mainBranch])).rows).toEqual([{ name: "Main", archived_at: null }]);
  });
  test("not through one of two clinics the same person owns", async () => {
    const { rows } = await admin.query("insert into organization_members (organization_id, user_id) values ($1, $2) returning id", [b.id, a.owner.userId]);
    await admin.query("insert into member_role_assignments (organization_id, member_id, role_id) values ($1, $2, $3)", [b.id, rows[0].id, b.roles.owner]);
    expect((await attempts(a.owner, b.id, a)).slice(1)).toEqual(Array(3).fill("NOT_FOUND"));
    expect((await listBranches(db, a.owner, b.id, { archived: false, search: "" })).map((x) => x.id)).not.toContain(a.mainBranch);
  });
  test("an identifier that does not exist or is not one is simply not found", async () => {
    const { version } = await get(a, "MAIN");
    for (const id of [randomUUID(), "x' or true --"]) expect(await archiveBranch(db, a.owner, a.id, id, { version })).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});
