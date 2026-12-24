import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "tools/*/src/**/*.test.ts", "tests/**/*.test.ts", "apps/*/src/**/*.test.ts"],
    testTimeout: 20000,
    passWithNoTests: true,
  },
});
