import { type Browser, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { holdsRenderer, openPlayer, type Player, recordScripts } from "./browser.ts";

// `yarn seed`'s accounts, which global-setup.ts adds to the server's database.
const PASSWORD = "password1234";
const ANA = { email: "ana@example.com", username: "Ana" };
const BO = { email: "bo@example.com", username: "Bo" };
const GAME_NAME = "E2E skirmish";
const GAME_PASSWORD = "secret-word";
const TITLE = "Wargaming Simulator";
const FLOW_TIMEOUT_MS = 90_000;

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const players = (page: Page) => page.getByRole("list", { name: "Players" }).getByRole("listitem");

/** Signs in on the page `/sign-in` is showing, and waits for the header to name the player. */
async function signIn(page: Page, { email, username }: { email: string; username: string }) {
  await heading(page, "Sign in").waitFor();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Sign in").click();
  await page.getByRole("banner").getByRole("button", { name: username, exact: true }).waitFor();
}

async function createPrivateGame(page: Page): Promise<void> {
  await page.getByRole("link", { name: "New game", exact: true }).click();
  await heading(page, "New online game").waitFor();
  await page.getByLabel("Name", { exact: true }).fill(GAME_NAME);
  await page.getByRole("radio", { name: "Private", exact: true }).click();
  await page.getByLabel("Password", { exact: true }).fill(GAME_PASSWORD);
  await button(page, "Create game").click();
  await heading(page, GAME_NAME).waitFor();
}

async function copyInviteLink(page: Page): Promise<string> {
  await button(page, "Copy invite link").click();
  await page.getByRole("status").getByText("Copied", { exact: true }).waitFor();
  return String(await page.evaluate("navigator.clipboard.readText()"));
}

/** Opens `/games`, `/games/new` and the game's page, each by its address. */
async function openGamesPages(page: Page, gamePath: string): Promise<void> {
  const pages: [path: string, name: string][] = [
    ["/games", "Online games"],
    ["/games/new", "New online game"],
    ["/games/past", "Past games"],
    [gamePath, GAME_NAME],
  ];
  for (const [path, name] of pages) {
    await page.goto(`${inject("baseUrl")}${path}`);
    await heading(page, name).waitFor();
    expect(await page.title()).toBe(TITLE);
  }
}

async function leave(page: Page): Promise<void> {
  await button(page, "Leave").click();
  await page
    .getByRole("dialog", { name: "Leave this game?" })
    .getByRole("button", { name: "Leave" })
    .click();
  await heading(page, "Online games").waitFor();
}

describe("an online game from the home page to leaving it", () => {
  let browser: Browser;
  let ana: Player;
  let bo: Player;

  beforeAll(async () => {
    browser = await chromium.launch();
    ana = await openPlayer(browser);
    bo = await openPlayer(browser);
    await ana.context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: inject("baseUrl"),
    });
  });

  afterAll(async () => {
    await browser.close();
  });

  it(
    "[page.play-online#signed-in] [page.addresses#games] Ana plays online from the home page, creates a private game and copies its link; Bo joins from it, Ana sees Bo arrive, the games pages open directly, and both leave",
    async () => {
      const baseUrl = inject("baseUrl");
      const anaScripts = recordScripts(ana.page);
      await ana.page.goto(`${baseUrl}/sign-in`);
      await signIn(ana.page, ANA);
      await heading(ana.page, TITLE).waitFor();
      await ana.page.getByRole("link", { name: "Play online", exact: true }).click();
      await heading(ana.page, "Online games").waitFor();
      expect(new URL(ana.page.url()).pathname).toBe("/games");

      await createPrivateGame(ana.page);
      const gamePath = new URL(ana.page.url()).pathname;
      const invite = await copyInviteLink(ana.page);

      await bo.page.goto(invite);
      await signIn(bo.page, BO);
      await heading(bo.page, GAME_NAME).waitFor();
      await button(bo.page, "Join").click();
      await expect.poll(() => players(bo.page).allTextContents()).toEqual(["Ana", "Bo"]);
      expect(new URL(bo.page.url()).search).toBe("");

      await expect.poll(() => players(ana.page).allTextContents()).toEqual(["Ana", "Bo"]);

      await openGamesPages(ana.page, gamePath);
      await leave(ana.page);
      await leave(bo.page);
      await bo.page.goto(`${baseUrl}${gamePath}`);
      await heading(bo.page, "Game not found").waitFor();

      await ana.page.waitForLoadState("networkidle");
      expect(await holdsRenderer(ana.page, anaScripts)).toBe(false);
      expect(ana.errors).toEqual([]);
      expect(bo.errors).toEqual([]);
    },
    FLOW_TIMEOUT_MS,
  );
});
