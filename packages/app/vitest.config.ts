import { globSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";
import viteConfig from "./vite.config.ts";

const root = fileURLToPath(new URL(".", import.meta.url));

// Coverage applies to the pure view logic. Until src/logic/ has files there is nothing to
// measure, and an empty report would fail the thresholds; it turns on with the first file.
const hasLogic = globSync("src/logic/**/*.{ts,tsx}", { cwd: root }).length > 0;

/** Emulates the operating system's colour-scheme preference (design §7). */
const emulateColorScheme: BrowserCommand<[colorScheme: "light" | "dark"]> = async (
  { page },
  colorScheme,
) => {
  await page.emulateMedia({ colorScheme });
};

/**
 * Moves the mouse out of the browser window, above its top-left corner, and releases the left
 * button there (`drag.move#release-outside`): `userEvent` only moves within elements.
 */
const releaseOutsideWindow: BrowserCommand<[]> = async ({ page }) => {
  await page.mouse.move(-20, -20);
  await page.mouse.up();
};

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: { name: "unit", environment: "node", include: ["test/unit/**/*.test.ts"] },
        },
        {
          extends: true,
          test: {
            name: "browser",
            include: ["test/browser/**/*.test.{ts,tsx}"],
            exclude: ["test/browser/engines.test.tsx"],
            browser: {
              enabled: true,
              provider: playwright(),
              headless: true,
              viewport: { width: 1280, height: 800 },
              instances: [{ browser: "chromium" }],
              commands: { emulateColorScheme, releaseOutsideWindow },
            },
          },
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
