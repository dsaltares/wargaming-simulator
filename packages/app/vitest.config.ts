import { globSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

const root = fileURLToPath(new URL(".", import.meta.url));

// Coverage applies to the pure view logic. Until src/logic/ has files there is nothing to
// measure, and an empty report would fail the thresholds; it turns on with the first file.
const hasLogic = globSync("src/logic/**/*.{ts,tsx}", { cwd: root }).length > 0;

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: { name: "unit", environment: "node", include: ["test/unit/**/*.test.ts"] },
        },
      ],
      passWithNoTests: true,
      coverage: {
        enabled: hasLogic,
        provider: "v8",
        include: ["src/logic/**"],
        reporter: ["text-summary"],
        thresholds: { lines: 95, functions: 95, branches: 90 },
      },
    },
  }),
);
