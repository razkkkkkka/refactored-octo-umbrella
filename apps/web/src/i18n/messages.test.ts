import { expect, test } from "vitest";
import en from "../../messages/en.json";
import id from "../../messages/id.json";

const flat = (value: unknown, path = ""): [string, string][] =>
  typeof value === "string" ? [[path, value]] : Object.entries(value as object).flatMap(([k, v]) => flat(v, path ? `${path}.${k}` : k));
const placeholders = (s: string) => (s.match(/\{\w+/g) ?? []).sort().join();

test("both languages have the same messages with the same placeholders", () => {
  const shape = (m: unknown) => Object.fromEntries(flat(m).map(([k, v]) => [k, placeholders(v)]));
  expect(shape(en)).toEqual(shape(id));
  for (const [key, text] of [...flat(en), ...flat(id)]) expect(text.trim(), key).not.toBe("");
});
