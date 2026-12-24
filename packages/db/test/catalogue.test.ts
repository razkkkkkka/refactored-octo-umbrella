import { expect, test } from "vitest";
import { admin } from "./fixtures";

// Reads the live catalogue, so a table added later is checked without anyone remembering to add it here.
// The few tables that are not owned by one organization are listed on purpose.
const notTenantOwned = ["organizations", "permissions", "profiles"];
const names = async (query: string, values: unknown[] = []) => (await admin.query(query, values)).rows.map((r) => r.name as string);

test("every table has row level security and at least one policy", async () => {
  expect(
    await names(`select c.oid::regclass::text as name from pg_class c
      where c.relkind in ('r', 'p') and c.relnamespace in ('public'::regnamespace, 'platform'::regnamespace)
        and (not c.relrowsecurity or not exists (select from pg_policy p where p.polrelid = c.oid))`),
  ).toEqual([]);
});

test("every tenant table has a required organization_id", async () => {
  expect(
    await names(`select c.relname as name from pg_class c
      where c.relkind in ('r', 'p') and c.relnamespace = 'public'::regnamespace and c.relname <> all ($1)
        and not exists (select from pg_attribute a where a.attrelid = c.oid and a.attname = 'organization_id' and a.attnotnull)`, [notTenantOwned]),
  ).toEqual([]);
});

test("links between tenant tables always include the organization", async () => {
  expect(
    await names(`select k.conrelid::regclass || '.' || k.conname as name from pg_constraint k
      where k.contype = 'f' and k.connamespace = 'public'::regnamespace
        and k.confrelid::regclass::text <> all ($1) and k.confrelid <> 'auth.users'::regclass
        and not exists (select from pg_attribute a where a.attrelid = k.conrelid and a.attnum = any (k.conkey) and a.attname = 'organization_id')`, [notTenantOwned]),
  ).toEqual([]);
});

test("every foreign key has an index that starts with its columns", async () => {
  expect(
    await names(`select k.conrelid::regclass || '.' || k.conname as name from pg_constraint k
      where k.contype = 'f' and k.connamespace in ('public'::regnamespace, 'platform'::regnamespace)
        and not exists (select from pg_index i where i.indrelid = k.conrelid and i.indpred is null
          and (i.indkey::int2[])[0:cardinality(k.conkey) - 1] @> k.conkey)`),
  ).toEqual([]);
});

test("update policies check the row after the change as well as before", async () => {
  expect(
    await names(`select polrelid::regclass || '.' || polname as name from pg_policy
      where polcmd in ('w', '*') and polwithcheck is null and polrelid::regclass::text not like 'auth.%' and polrelid::regclass::text not like 'storage.%' and polrelid::regclass::text not like 'realtime.%'`),
  ).toEqual([]);
});

test("privileged functions pin their search path and are closed to the public", async () => {
  expect(
    await names(`select p.oid::regprocedure::text as name from pg_proc p
      where p.pronamespace in ('app'::regnamespace, 'public'::regnamespace, 'platform'::regnamespace)
        and (p.proconfig is null or not 'search_path=""' = any (p.proconfig)
             or has_function_privilege('anon', p.oid, 'execute'))`),
  ).toEqual([]);
});

test("the anonymous and service API roles have no access to our tables", async () => {
  expect(
    await names(`select r || ' ' || c.relname as name from pg_class c, unnest(array['anon', 'service_role']) r
      where c.relkind in ('r', 'p', 'v') and c.relnamespace in ('public'::regnamespace, 'platform'::regnamespace)
        and has_table_privilege(r, c.oid, 'select, insert, update, delete, truncate')`),
  ).toEqual([]);
});
