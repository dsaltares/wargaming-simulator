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

// drag.move#release-outside: userEvent only moves the mouse within elements.
const releaseOutsideWindow: BrowserCommand<[]> = async ({ page }) => {
  await page.mouse.move(-20, -20);
  await page.mouse.up();
};

const MODELS_DIR = "public/terrain/models/";

// light.natural-models#matte: the browser can't list the models folder itself.
const listModelFiles: BrowserCommand<[]> = () =>
  globSync(`${MODELS_DIR}**/*.{glb,gltf}`, { cwd: root }).map((path) =>
    path.slice(MODELS_DIR.length),
  );

const PIXEL_TESTS = "test/browser/**/*.pixels.test.{ts,tsx}";

// Vitest names each project's instances in place, so projects can't share one object.
const chromium = () => ({
  enabled: true,
  provider: playwright(),
  headless: true,
  viewport: { width: 1280, height: 800 },
  instances: [{ browser: "chromium" as const }],
  commands: { emulateColorScheme, releaseOutsideWindow, listModelFiles },
});

export default mergeConfig(
  viteConfig,
  defineConfig({
    // Found late otherwise, Vite reloads mid-run and a test's iframe can time out.
    // Several worktrees test at once: take the next free port instead of failing on a busy one.
    server: { strictPort: false },
    optimizeDeps: { include: ["react-dom/client"] },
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
            exclude: ["test/browser/engines.test.tsx", PIXEL_TESTS],
            setupFiles: ["test/browser/setup.ts", "test/browser/no-drawing.ts"],
            browser: chromium(),
            // The default 50 ms is longer than most of what these tests wait for.
            expect: { poll: { interval: 10 } },
          },
        },
        {
          extends: true,
          test: {
            name: "pixels",
            include: [PIXEL_TESTS],
            setupFiles: ["test/browser/setup.ts"],
            browser: chromium(),
          },
        },
        {
          extends: true,
          test: {
            name: "engines",
            include: ["test/browser/engines.test.tsx"],
            setupFiles: ["test/browser/setup.ts"],
            browser: {
              enabled: true,
              provider: playwright(),
              headless: true,
              viewport: { width: 1280, height: 800 },
              instances: [
                { browser: "chromium" },
                // Headless Firefox on Linux has no GL driver, so no WebGL 2; headed under Xvfb
                // (`xvfb-run` in CI) it gets Mesa's software renderer.
                { browser: "firefox", headless: process.platform !== "linux" },
                { browser: "webkit" },
              ],
              commands: { emulateColorScheme },
            },
          },
        },
      ],
      passWithNoTests: true,
      // V8 coverage refuses Firefox and WebKit, so scripts/test.ts runs `engines` on its own
      // with coverage off.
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
