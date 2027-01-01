import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // `yarn factory check coverage` adds up every package's and applies the thresholds.
    coverage: {
      provider: "v8",
      include: ["../core/src/**"],
      allowExternal: true,
      reporter: ["json"],
      reportsDirectory: "../../reports/coverage/server",
    },
    projects: [
      {
        extends: true,
        test: { name: "server", include: ["test/**/*.test.ts"], exclude: ["test/e2e/**"] },
      },
      {
        extends: true,
        test: {
          name: "e2e",
          include: ["test/e2e/**/*.test.ts"],
          globalSetup: ["test/e2e/global-setup.ts"],
          testTimeout: 30_000,
          hookTimeout: 30_000,
          // A poll waits for the production build's page, which can take seconds on a loaded runner.
          expect: { poll: { timeout: 15_000 } },
        },
      },
    ],
  },
});
