import { expect, test } from "vitest";
import { fromDatabaseError } from "../index";

test("a refusal by the database becomes an expected failure without database details", () => {
  expect(fromDatabaseError(Object.assign(new Error("internal detail"), { code: "BC001" }))).toEqual({
    ok: false,
    error: { code: "CONFLICT", reason: "last_owner" },
  });
});

test("anything unrecognized is rethrown, not hidden", () => {
  const bug = new Error("bug");
  expect(() => fromDatabaseError(bug)).toThrow(bug);
  expect(() => fromDatabaseError(Object.assign(new Error("syntax"), { code: "42601" }))).toThrow("syntax");
});
