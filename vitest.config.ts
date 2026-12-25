import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "tools/*/src/**/*.test.ts", "tests/**/*.test.ts", "apps/*/src/**/*.test.ts"],
    // Building every model twice takes 15 s on a quiet machine; a server that tests before it publishes is slower.
    testTimeout: 120000,
    passWithNoTests: true,
  },
});
