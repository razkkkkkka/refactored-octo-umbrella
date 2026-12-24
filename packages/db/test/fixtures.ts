import { createHash, randomBytes, randomUUID } from "node:crypto";
import { sql } from "kysely";
import pg from "pg";
import { afterAll } from "vitest";
import { createDatabase, sqlState, type Identity, type Tx } from "../src/index";
import { adminUrl, clinicUrl, platformUrl } from "./config";

export const db = createDatabase({ clinicUrl, platformUrl, maxConnections: 8 });
/** The database owner. Only for preparing data and for checking what really happened. */
export const admin = new pg.Pool({ connectionString: adminUrl, max: 4 });

afterAll(async () => {
  await Promise.all([db.close(), admin.end()]);
});

export interface Person extends Identity {
  email: string;
}

export async function person(options: { verified?: boolean; name?: string } = {}): Promise<Person> {
  const userId = randomUUID();
  const email = `${userId}@example.test`;
  await admin.query(
    `insert into auth.users (id, aud, role, email, email_confirmed_at, raw_user_meta_data)
     values ($1, 'authenticated', 'authenticated', $2, $3, $4)`,
    [userId, email, options.verified === false ? null : new Date(), { full_name: options.name ?? "Test Person" }],
  );
  return { userId, email, aal: "aal1" };
}

export const createOrganization = (tx: Tx, slug: string) =>
  sql<{ id: string }>`select app.create_organization('Test Clinic', ${slug}, 'IDR', 'id', 'Main', 'MAIN', 'Asia/Jakarta') as id`
    .execute(tx)
    .then((r) => r.rows[0]!.id);

export interface Clinic {
  id: string;
  owner: Person;
  mainBranch: string;
  secondBranch: string;
  roles: Record<"owner" | "admin" | "manager" | "receptionist" | "therapist" | "finance" | "marketing", string>;
}

/** A clinic made the way a real one is, plus a second branch. */
export async function clinic(): Promise<Clinic> {
  const owner = await person();
  return db.withUser(owner, async (tx) => {
    const id = await createOrganization(tx, `t-${randomBytes(8).toString("hex")}`);
    const second = await tx
      .insertInto("branches")
      .values({ organization_id: id, name: "Second", code: "TWO", timezone: "Asia/Makassar" })
      .returning("id")
      .executeTakeFirstOrThrow();
    const main = await tx.selectFrom("branches").select("id").where("organization_id", "=", id).where("code", "=", "MAIN").executeTakeFirstOrThrow();
    const roles = await tx.selectFrom("roles").select(["id", "template_key"]).where("organization_id", "=", id).execute();
    return {
      id,
      owner,
      mainBranch: main.id,
      secondBranch: second.id,
      roles: Object.fromEntries(roles.map((r) => [r.template_key, r.id])) as Clinic["roles"],
    };
  });
}

/** Adds someone directly, skipping the invitation. */
export const member = (c: Clinic, role: keyof Clinic["roles"], branch: string | null = null) => memberWith(c, c.roles[role], branch);

/** The same with any role, for roles that the clinic added. */
export async function memberWith(c: Clinic, roleId: string, branch: string | null = null) {
  const who = await person();
  const { rows } = await admin.query(
    `with m as (insert into organization_members (organization_id, user_id) values ($1, $2) returning id)
     insert into member_role_assignments (organization_id, member_id, role_id, branch_id)
     select $1, m.id, $3, $4 from m returning member_id`,
    [c.id, who.userId, roleId, branch],
  );
  return { ...who, memberId: rows[0].member_id as string };
}

export async function memberIdOf(c: Clinic, who: Identity): Promise<string> {
  const { rows } = await admin.query("select id from organization_members where organization_id = $1 and user_id = $2", [c.id, who.userId]);
  return rows[0].id;
}

/** Adds a role directly, with permissions its future editors may not have. */
export async function customRole(c: Clinic, name: string, permissions: string[]): Promise<string> {
  const { rows } = await admin.query("insert into roles (organization_id, name) values ($1, $2) returning id", [c.id, name]);
  await admin.query("insert into role_permissions select $1, $2, unnest($3::text[])", [c.id, rows[0].id, permissions]);
  return rows[0].id;
}

export function invitationToken() {
  const token = randomBytes(32);
  return { token, hash: createHash("sha256").update(token).digest() };
}

/** Resolves to the Postgres error code, or "allowed" if nothing was refused. */
export async function refusal(attempt: Promise<unknown>): Promise<string> {
  try {
    await attempt;
    return "allowed";
  } catch (error) {
    const state = sqlState(error);
    if (!state) throw error;
    return state;
  }
}
