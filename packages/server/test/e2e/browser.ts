import type { GameState } from "@wargaming/core/model/game-state.ts";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright";
import { inject } from "vitest";

export const VIEWPORT = { width: 1280, height: 800 };

/** The camera parameters the app reports (its `camera.model`). */
export type CameraParams = {
  focus: { x: number; y: number };
  distance: number;
  yaw: number;
  pitch: number;
};

/** The app's `window.__wargaming` test bridge, as far as these tests read it. */
type TestBridge = {
  getState(): GameState;
  getCamera(): CameraParams;
  commandCount(): number;
  getHistory(): { step: number; saved: number | null };
};

declare global {
  // The page's `window.__wargaming`, read inside `page.evaluate` callbacks.
  var __wargaming: TestBridge | undefined;
}

/** A 1 × 1 white PNG. */
const PLACEHOLDER_IMAGE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

export type Session = { browser: Browser; context: BrowserContext; page: Page; errors: string[] };

/** A Chromium page at 1280 × 800 with the OS preferring light, recording console errors. */
export async function openSession(): Promise<Session> {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT, colorScheme: "light" });
  // The mat textures aren't committed yet (table-mat's next ticket); until then a placeholder
  // keeps their 404s out of the console errors.
  await context.route("**/mats/*.jpg", (route) =>
    route.fulfill({ contentType: "image/png", body: PLACEHOLDER_IMAGE }),
  );
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return { browser, context, page, errors };
}

/** Opens the served app and waits until the 3D view has framed the table. */
export async function openApp(page: Page): Promise<void> {
  await page.goto(inject("baseUrl"));
  await tableFramed(page);
}

/** Waits until the 3D view has framed the table, after opening or reloading the app. */
export async function tableFramed(page: Page): Promise<void> {
  await page.locator("canvas").waitFor();
  // The camera store starts at distance 1000 until the view measures itself and frames the table.
  await page.waitForFunction(() => {
    const camera = globalThis.__wargaming?.getCamera();
    return camera !== undefined && camera.distance !== 1000;
  });
}

export function readState(page: Page): Promise<GameState | undefined> {
  return page.evaluate(() => globalThis.__wargaming?.getState());
}

export async function readCamera(page: Page): Promise<CameraParams> {
  const camera = await page.evaluate(() => globalThis.__wargaming?.getCamera());
  if (camera === undefined) {
    throw new Error("The page has no window.__wargaming test bridge");
  }
  return camera;
}
