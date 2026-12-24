import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { admin } from "./fixtures";

// Clinics live at /<address>, so a clinic called like one of our own pages would be unreachable.
test("no clinic can take the address of one of our pages", async () => {
  const app = new URL("../../../apps/web/src/app/", import.meta.url);
  const pages = readdirSync(app, { withFileTypes: true }).filter((e) => e.isDirectory() && /^[a-z]/.test(e.name)).map((e) => e.name);
  expect(pages).toContain("sign-in");
  const { rows } = await admin.query("select string_agg(pg_get_constraintdef(oid), ' ') as def from pg_constraint where conrelid = 'public.organizations'::regclass and contype = 'c'");
  expect(pages.filter((p) => !rows[0].def.includes(`'${p}'`))).toEqual([]);
});
