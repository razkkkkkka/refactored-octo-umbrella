import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{apps,packages}/*/{src,test}/**/*.test.ts", "tooling/*.test.ts"],
    globalSetup: ["packages/db/test/global-setup.ts"],
    testTimeout: 20_000,
  },
});
