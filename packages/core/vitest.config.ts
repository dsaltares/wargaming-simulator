import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    coverage: {
      enabled: true,
      provider: "v8",
      include: ["src/**"],
      // `yarn factory check coverage` adds up every package's and applies the thresholds.
      reporter: ["json"],
      reportsDirectory: "../../reports/coverage/core",
    },
  },
});
