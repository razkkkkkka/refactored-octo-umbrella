import next from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// Dependencies point one way: apps -> domain -> db, and apps -> ui.
const layer = (files, patterns) => ({ files, rules: { "no-restricted-imports": ["error", { patterns }] } });
const forbid = (group, message) => ({ group, message });
const driver = forbid(["pg", "pg/*"], "Only packages/db opens database connections.");
const internals = forbid(["@clinic-os/*/*"], "Import a package through its index.");

export default tseslint.config(
  { ignores: ["**/.next/**", "**/node_modules/**", "**/next-env.d.ts", "**/*.generated.ts"] },
  tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-syntax": [
        "error",
        { selector: "MemberExpression[object.name='sql'][property.name=/^(raw|lit)$/]", message: "Builds SQL from a string. Use a parameter, sql.ref or sql.table." },
      ],
    },
  },
  layer(["packages/db/**"], [internals, forbid(["@clinic-os/domain", "@clinic-os/ui", "react", "next", "next/*"], "The database layer depends on nothing above it.")]),
  layer(["packages/domain/**"], [internals, driver, forbid(["@clinic-os/ui", "react", "react/*", "next", "next/*"], "Business rules do not know about the interface.")]),
  layer(["packages/ui/**"], [internals, driver, forbid(["@clinic-os/db", "@clinic-os/domain", "kysely"], "Components receive data; they do not fetch it.")]),
  layer(["apps/web/**"], [internals, driver, forbid(["@clinic-os/db", "kysely"], "Go through @clinic-os/domain. Only src/server may touch the database.")]),
  layer(["apps/web/src/server/**"], [internals, driver]),
  // Browser tests prepare, as a real person, what the interface cannot do yet.
  layer(["apps/web/e2e/**"], [internals, driver]),
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: { "@next/next": next, "react-hooks": reactHooks },
    settings: { next: { rootDir: "apps/web" } },
    rules: { ...next.configs.recommended.rules, ...next.configs["core-web-vitals"].rules, ...reactHooks.configs.recommended.rules },
  },
);
