import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

// Mutation testing (stryker.config.json) runs the unit project only: the vitest runner can't pick
// a project, and browser tests are far too slow to run once per mutant.
export default mergeConfig(
  viteConfig,
  defineConfig({ test: { environment: "node", include: ["test/unit/**/*.test.ts"] } }),
);
