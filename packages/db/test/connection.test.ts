import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import pg from "pg";
import { expect, test } from "vitest";
import { clinicUrl, platformUrl } from "./config";
import { admin, clinic, db, member, person, refusal } from "./fixtures";

const raw = async (url: string, query: string) => {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await refusal(client.query(query));
  } finally {
    await client.end();
  }
};

test("the clinic login can read nothing until it acts as a person", async () => {
  expect(await raw(clinicUrl, "select * from organizations")).toBe("42501");
});

test("identity does not leak between people sharing pooled connections", async () => {
  const [a, b] = await Promise.all([clinic(), clinic()]);
  const visible = (who: typeof a.owner) =>
    db.withUser(who, async (tx) => (await tx.selectFrom("organizations").select("id").execute()).map((o) => o.id));
  const results = await Promise.all(Array.from({ length: 60 }, (_, i) => visible(i % 2 ? a.owner : b.owner)));
  results.forEach((ids, i) => expect(ids).toEqual([i % 2 ? a.id : b.id]));
  expect(await raw(clinicUrl, "select * from organizations")).toBe("42501");
});

test("a failed operation leaves nothing behind", async () => {
  const c = await clinic();
  await expect(
    db.withUser(c.owner, async (tx) => {
      await tx.updateTable("organizations").set({ name: "Half done" }).where("id", "=", c.id).execute();
      throw new Error("stop");
    }),
  ).rejects.toThrow("stop");
  const { rows } = await admin.query("select name from organizations where id = $1", [c.id]);
  expect(rows[0].name).toBe("Test Clinic");
});

test("suspending someone takes effect on their next query, with the same session", async () => {
  const c = await clinic();
  const m = await member(c, "receptionist", c.mainBranch);
  const count = () => db.withUser(m, async (tx) => (await tx.selectFrom("organizations").select("id").execute()).length);
  expect(await count()).toBe(1);
  await db.withUser(c.owner, (tx) => tx.updateTable("organization_members").set({ status: "suspended" }).where("id", "=", m.memberId).execute());
  expect(await count()).toBe(0);
});

test("a clinic that requires two-factor gives no access without it", async () => {
  const c = await clinic();
  const require = (aal: "aal1" | "aal2") =>
    db.withUser({ ...c.owner, aal }, (tx) => tx.updateTable("organizations").set({ require_mfa: true }).where("id", "=", c.id).execute());
  expect(await refusal(require("aal1"))).toBe("42501");
  expect(await refusal(require("aal2"))).toBe("allowed");
  const roles = (aal: "aal1" | "aal2") => db.withUser({ ...c.owner, aal }, async (tx) => (await tx.selectFrom("roles").select("id").execute()).length);
  expect(await roles("aal1")).toBe(0);
  expect(await roles("aal2")).toBe(7);
});

test("someone who set up two-factor gets no clinic access until they pass it", async () => {
  const c = await clinic();
  const roles = (aal: "aal1" | "aal2") => db.withUser({ ...c.owner, aal }, async (tx) => (await tx.selectFrom("roles").select("id").execute()).length);
  const factor = "insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret) values (gen_random_uuid(), $1, 'totp', $2, now(), now(), 'x')";
  await admin.query(factor, [c.owner.userId, "unverified"]);
  expect(await roles("aal1")).toBe(7);
  await admin.query(factor, [c.owner.userId, "verified"]);
  expect(await roles("aal1")).toBe(0);
  expect(await roles("aal2")).toBe(7);
});

test("a session counts as active only for its own person and until it is signed out", async () => {
  const [a, b] = [await person(), await person()];
  const session = randomUUID();
  await admin.query("insert into auth.sessions (id, user_id, created_at, updated_at) values ($1, $2, now(), now())", [session, a.userId]);
  const active = (who: typeof a) => db.withUser(who, async (tx) => (await sql<{ ok: boolean }>`select app.session_is_active(${session}) as ok`.execute(tx)).rows[0]!.ok);
  expect([await active(a), await active(b)]).toEqual([true, false]);
  await admin.query("update auth.sessions set not_after = now() - interval '1 minute' where id = $1", [session]);
  expect(await active(a)).toBe(false);
  await admin.query("delete from auth.sessions where id = $1", [session]);
  expect(await active(a)).toBe(false);
});

test("platform mode needs a staff record and two-factor, and shows totals only", async () => {
  const c = await clinic();
  const staff = await person();
  const overview = (who: typeof staff) =>
    db.withPlatform(who, (tx) => sql<{ active_branches: number; active_members: number }>`
      select active_branches, active_members from platform.organization_overview where id = ${c.id}`.execute(tx).then((r) => r.rows));
  expect(await overview({ ...staff, aal: "aal2" })).toEqual([]);
  await admin.query("insert into platform.staff (user_id) values ($1)", [staff.userId]);
  expect(await overview(staff)).toEqual([]);
  expect(await overview({ ...staff, aal: "aal2" })).toEqual([{ active_branches: 2, active_members: 1 }]);
  expect(await overview({ ...c.owner, aal: "aal2" })).toEqual([]);
  for (const table of ["organizations", "branches", "profiles", "organization_members", "invitations", "audit_logs"]) {
    expect(await raw(platformUrl, `select * from ${table}`), table).toBe("42501");
  }
  // Being platform staff gives no way into a clinic through clinic mode either.
  expect(await db.withUser({ ...staff, aal: "aal2" }, (tx) => tx.selectFrom("organizations").select("id").execute())).toEqual([]);
});
