import { type Browser, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import {
  holdsLiveClient,
  holdsRenderer,
  openPlayer,
  type Player,
  readState,
  recordScripts,
  tableFramed,
} from "./browser.ts";

// `yarn seed`'s accounts, which global-setup.ts adds to the server's database.
const PASSWORD = "password1234";
const ANA = { email: "ana@example.com", username: "Ana" };
const BO = { email: "bo@example.com", username: "Bo" };
const GAME_NAME = "E2E shared table";
const TITLE = "Wargaming Simulator";
const FLOW_TIMEOUT_MS = 120_000;

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Signs in on the page `/sign-in` is showing. */
async function submitSignIn(page: Page, email: string) {
  await heading(page, "Sign in").waitFor();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Sign in").click();
}

/** Signs in, and waits for the header to name the player. */
async function signIn(page: Page, { email, username }: { email: string; username: string }) {
  await submitSignIn(page, email);
  await page.getByRole("banner").getByRole("button", { name: username, exact: true }).waitFor();
}

/** Creates a public game from `/games/new` and returns its page's path. */
async function createGame(page: Page): Promise<string> {
  await page.goto(`${inject("baseUrl")}/games/new`);
  await heading(page, "New online game").waitFor();
  await page.getByLabel("Name", { exact: true }).fill(GAME_NAME);
  await button(page, "Create game").click();
  await heading(page, GAME_NAME).waitFor();
  return new URL(page.url()).pathname;
}

/** Opens the game's table by its address and waits until it is framed. */
async function openTable(page: Page, gamePath: string): Promise<void> {
  await page.goto(`${inject("baseUrl")}${gamePath}/table?lighting=basic`);
  await tableFramed(page);
}

describe("a shared table on the production build", () => {
  let browser: Browser;
  let ana: Player;
  let bo: Player;
  let stranger: Player;

  beforeAll(async () => {
    browser = await chromium.launch();
    ana = await openPlayer(browser);
    bo = await openPlayer(browser);
    stranger = await openPlayer(browser);
  });

  afterAll(async () => {
    await browser.close();
  });

  it(
    "[online.open] the table arrives over the WebSocket for Ana, also after signing in; Bo, not in the game, gets its page; no other page loads the WebSocket client",
    async () => {
      const baseUrl = inject("baseUrl");
      const scripts = recordScripts(ana.page);
      await ana.page.goto(`${baseUrl}/sign-in`);
      await signIn(ana.page, ANA);
      const gamePath = await createGame(ana.page);
      await ana.page.goto(`${baseUrl}/play?lighting=basic`);
      await tableFramed(ana.page);
      await ana.page.waitForLoadState("networkidle");
      const before = [...scripts];

      await openTable(ana.page, gamePath);
      expect(await ana.page.title()).toBe(TITLE);
      expect((await readState(ana.page))?.stands.length).toBeGreaterThan(0);
      expect(await ana.page.getByRole("banner").count()).toBe(0);
      expect(await holdsLiveClient(ana.page, before)).toBe(false);
      expect(await holdsRenderer(ana.page, before)).toBe(true);
      expect(await holdsLiveClient(ana.page, scripts)).toBe(true);

      await bo.page.goto(`${baseUrl}/sign-in`);
      await signIn(bo.page, BO);
      await bo.page.goto(`${baseUrl}${gamePath}/table`);
      await button(bo.page, "Join").waitFor();
      expect(new URL(bo.page.url()).pathname).toBe(gamePath);

      await stranger.page.goto(`${baseUrl}${gamePath}/table?lighting=basic`);
      await submitSignIn(stranger.page, ANA.email);
      await tableFramed(stranger.page);
      expect(new URL(stranger.page.url()).pathname).toBe(`${gamePath}/table`);
      await stranger.page.goto(baseUrl);

      await ana.page.goto(`${baseUrl}${gamePath}`);
      await button(ana.page, "Leave").click();
      await ana.page
        .getByRole("dialog", { name: "Leave this game?" })
        .getByRole("button", { name: "Leave" })
        .click();
      await heading(ana.page, "Online games").waitFor();
      expect(ana.errors).toEqual([]);
      expect(bo.errors).toEqual([]);
      expect(stranger.errors).toEqual([]);
    },
    FLOW_TIMEOUT_MS,
  );
});
