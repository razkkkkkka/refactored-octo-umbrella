import { sql } from "kysely";
import { beforeAll, describe, expect, test } from "vitest";
import { admin, clinic, db, invitationToken, person, refusal, type Clinic } from "./fixtures";

let mine: Clinic;
let theirs: Clinic;
let tables: string[];

beforeAll(async () => {
  [mine, theirs] = await Promise.all([clinic(), clinic()]);
  await db.withUser(theirs.owner, (tx) =>
    tx.insertInto("invitations").values({
      organization_id: theirs.id, email: "someone@example.test", token_hash: invitationToken().hash,
      role_id: theirs.roles.receptionist, branch_id: theirs.mainBranch, invited_by: theirs.owner.userId,
    }).execute(),
  );
  const { rows } = await admin.query(
    `select c.relname as name from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'organization_id'
     where c.relkind in ('r', 'p') and c.relnamespace = 'public'::regnamespace order by 1`);
  tables = rows.map((r) => r.name);
});

// Every tenant table found in the database, not a list kept by hand.
test("a clinic owner cannot read, change, delete or add another clinic's rows, in any tenant table", async () => {
  expect(tables.length).toBeGreaterThanOrEqual(7);
  for (const table of tables) {
    const t = sql.table(table);
    const target = await admin.query(`select count(*)::int as n from ${table} where organization_id = $1`, [theirs.id]);
    expect(target.rows[0].n, `${table} has no row to protect; extend the fixture`).toBeGreaterThan(0);

    const seen = await db.withUser(mine.owner, (tx) => sql<{ n: number }>`select count(*)::int as n from ${t} where organization_id = ${theirs.id}`.execute(tx));
    expect(seen.rows[0]!.n, `read ${table}`).toBe(0);

    const { rows: columns } = await admin.query(
      `select column_name as name from information_schema.column_privileges
       where grantee = 'authenticated' and privilege_type = 'UPDATE' and table_schema = 'public' and table_name = $1`, [table]);
    for (const { name } of columns) {
      const changed = await db.withUser(mine.owner, (tx) =>
        sql`update ${t} set ${sql.ref(name)} = ${sql.ref(name)} where organization_id = ${theirs.id}`.execute(tx));
      expect(changed.numAffectedRows ?? 0n, `update ${table}.${name}`).toBe(0n);
    }

    const removed = await db
      .withUser(mine.owner, (tx) => sql`delete from ${t} where organization_id = ${theirs.id}`.execute(tx))
      .then((r) => Number(r.numAffectedRows ?? 0n), (e) => (e.code === "42501" ? 0 : Promise.reject(e)));
    expect(removed, `delete ${table}`).toBe(0);
    const after = await admin.query(`select count(*)::int as n from ${table} where organization_id = $1`, [theirs.id]);
    expect(after.rows[0].n, `${table} unchanged`).toBe(target.rows[0].n);
  }
});

describe("adding rows to another clinic", () => {
  test.each([
    ["branches", () => ({ organization_id: theirs.id, name: "X", code: "XX", timezone: "Asia/Jakarta" })],
    ["roles", () => ({ organization_id: theirs.id, name: "X" })],
    ["role_permissions", () => ({ organization_id: theirs.id, role_id: theirs.roles.receptionist, permission_key: "audit.read" })],
  ] as const)("is refused for %s", async (table, row) => {
    expect(await refusal(db.withUser(mine.owner, (tx) => tx.insertInto(table).values(row() as never).execute()))).toBe("42501");
  });

  test("is refused for role assignments, including with mixed identifiers", async () => {
    const { rows } = await admin.query("select id, organization_id from organization_members where organization_id = any ($1)", [[mine.id, theirs.id]]);
    const theirMember = rows.find((r) => r.organization_id === theirs.id).id;
    const attempts = [
      { organization_id: theirs.id, member_id: theirMember, role_id: theirs.roles.owner },
      { organization_id: mine.id, member_id: theirMember, role_id: mine.roles.receptionist },
      { organization_id: mine.id, member_id: theirMember, role_id: mine.roles.receptionist, branch_id: theirs.mainBranch },
    ];
    for (const values of attempts) {
      expect(await refusal(db.withUser(mine.owner, (tx) => tx.insertInto("member_role_assignments").values(values).execute()))).toMatch(/^(42501|23503)$/);
    }
  });
});

test("people in other clinics are invisible", async () => {
  const found = await db.withUser(mine.owner, (tx) => tx.selectFrom("profiles").select("id").where("id", "=", theirs.owner.userId).execute());
  expect(found).toEqual([]);
});

test("someone with no clinic sees nothing", async () => {
  const stranger = await person();
  for (const table of tables) {
    const seen = await db.withUser(stranger, (tx) => sql<{ n: number }>`select count(*)::int as n from ${sql.table(table)}`.execute(tx));
    expect(seen.rows[0]!.n, table).toBe(0);
  }
});

test("a person in two clinics has separate permissions in each", async () => {
  await admin.query(
    `with m as (insert into organization_members (organization_id, user_id) values ($1, $2) returning id)
     insert into member_role_assignments (organization_id, member_id, role_id) select $1, m.id, $3 from m`,
    [theirs.id, mine.owner.userId, theirs.roles.receptionist]);
  const rename = (id: string) => db.withUser(mine.owner, (tx) => tx.updateTable("branches").set({ name: "Renamed" }).where("id", "=", id).executeTakeFirst());
  expect((await rename(mine.mainBranch)).numUpdatedRows).toBe(1n);
  expect((await rename(theirs.mainBranch)).numUpdatedRows).toBe(0n);
  await admin.query("update organization_members set status = 'suspended' where organization_id = $1 and user_id = $2", [theirs.id, mine.owner.userId]);
});
