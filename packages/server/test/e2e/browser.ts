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

/** The game's commands, its current step and its saved step. */
export type History = { commands: unknown[]; step: number; saved: number | null };

/** The app's `window.__wargaming` test bridge, as far as these tests read it. */
type TestBridge = {
  getState(): GameState;
  getCamera(): CameraParams;
  setCamera(params: CameraParams): void;
  commandCount(): number;
  getHistory(): History;
  getTableTop(): { map: string; repeat: { x: number; y: number } } | null;
};

declare global {
  // The page's `window.__wargaming`, read inside `page.evaluate` callbacks.
  var __wargaming: TestBridge | undefined;
}

export type Session = { browser: Browser; context: BrowserContext; page: Page; errors: string[] };

export type Player = { context: BrowserContext; page: Page; errors: string[] };

/** A new context in `browser` at 1280 × 800 with the OS preferring light, recording console errors. */
export async function openPlayer(browser: Browser): Promise<Player> {
  const context = await browser.newContext({ viewport: VIEWPORT, colorScheme: "light" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, errors };
}

/** A Chromium page at 1280 × 800 with the OS preferring light, recording console errors. */
export async function openSession(): Promise<Session> {
  const browser = await chromium.launch();
  return { browser, ...(await openPlayer(browser)) };
}

/** Opens the served table at /play and waits until the 3D view has framed the table. */
export async function openApp(page: Page): Promise<void> {
  // Baking the sky takes seconds a load on CI's software GL.
  await page.goto(`${inject("baseUrl")}/play?lighting=basic`);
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

export async function readHistory(page: Page): Promise<History> {
  const history = await page.evaluate(() => globalThis.__wargaming?.getHistory());
  if (history === undefined) {
    throw new Error("The page has no window.__wargaming test bridge");
  }
  return history;
}

export async function readCamera(page: Page): Promise<CameraParams> {
  const camera = await page.evaluate(() => globalThis.__wargaming?.getCamera());
  if (camera === undefined) {
    throw new Error("The page has no window.__wargaming test bridge");
  }
  return camera;
}

// The 3D renderer's own messages survive minification.
const RENDERER_MARK = "WebGLRenderer";

/** Records the URL of every script the page loads. */
export function recordScripts(page: Page): string[] {
  const scripts: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") {
      scripts.push(response.url());
    }
  });
  return scripts;
}

// tRPC's WebSocket client's own message survives minification too.
const LIVE_CLIENT_MARK = "Closed before connection was established";

async function holdsMark(page: Page, urls: string[], mark: string): Promise<boolean> {
  for (const url of urls) {
    const body = await (await page.request.get(url)).text();
    if (body.includes(mark)) {
      return true;
    }
  }
  return false;
}

/** Whether any of these scripts holds the 3D renderer. */
export function holdsRenderer(page: Page, urls: string[]): Promise<boolean> {
  return holdsMark(page, urls, RENDERER_MARK);
}

/** Whether any of these scripts holds the WebSocket client of shared tables. */
export function holdsLiveClient(page: Page, urls: string[]): Promise<boolean> {
  return holdsMark(page, urls, LIVE_CLIENT_MARK);
}
