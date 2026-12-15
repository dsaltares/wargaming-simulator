import { defineConfig } from "vitest/config";
import { coverageThresholds } from "../../vitest.shared.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    coverage: {
      enabled: true,
      provider: "v8",
      include: ["src/**"],
      reporter: ["text-summary"],
      thresholds: coverageThresholds,
    },
  },
});
