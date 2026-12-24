import { ESLint } from "eslint";
import { expect, test } from "vitest";

const eslint = new ESLint({ cwd: new URL("..", import.meta.url).pathname });
const rules = async (filePath: string, code: string) =>
  (await eslint.lintText(code, { filePath })).flatMap((r) => r.messages.map((m) => m.ruleId));

test.each([
  ["packages/db/src/x.ts", 'import { ok } from "@clinic-os/domain"; ok(1);'],
  ["packages/domain/src/x.ts", 'import { useState } from "react"; useState();'],
  ["packages/domain/src/x.ts", 'import pg from "pg"; pg.Pool;'],
  ["apps/web/src/app/x.tsx", 'import { createDatabase } from "@clinic-os/db"; createDatabase;'],
  ["apps/web/src/server/x.ts", 'import { x } from "@clinic-os/db/src/database"; x();'],
])("%s may not contain: %s", async (file, code) => {
  expect(await rules(file, code)).toContain("no-restricted-imports");
});

test("SQL built from strings is refused", async () => {
  expect(await rules("packages/domain/src/x.ts", 'import { sql } from "kysely"; export const q = (s: string) => sql.raw(s);')).toContain("no-restricted-syntax");
});

test("the allowed direction is accepted", async () => {
  expect(await rules("packages/domain/src/x.ts", 'import { sqlState } from "@clinic-os/db"; export const s = sqlState(null);')).toEqual([]);
});
