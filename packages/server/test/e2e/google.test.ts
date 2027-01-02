import { type Browser, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { Browser as ApiBrowser } from "#test/support/browser.ts";
import type { GoogleProfile } from "#test/support/fake-google.ts";
import { createdGame, inviteOf } from "#test/support/lobby.ts";
import { openPlayer, type Player } from "./browser.ts";
import { fakeGooglePage } from "./google-page.ts";
import { linkInEmail, printedSoFar } from "./printed-emails.ts";

// `yarn seed`'s Ana, which global-setup.ts adds to the server's database.
const ANA = { email: "ana@example.com", password: "password1234" };
const GAME_NAME = "Google skirmish";
const PROFILE: GoogleProfile = {
  id: "e2e-google-id",
  email: "e2e-google@example.com",
  verified: true,
  name: "E2E Google",
  picture: "https://lh3.googleusercontent.com/e2e",
};
// Seeded Bo holds `Bo` on this server, so the new player takes another username.
const USERNAME = "Bea";
const PASSWORD = "google-player-1";
const FLOW_TIMEOUT_MS = 90_000;

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const header = (page: Page) => page.getByRole("banner");

/** Ana creates a private game through the API; returns its invite link. */
async function inviteLink(): Promise<{ link: string; ana: ApiBrowser; id: string }> {
  const baseUrl = inject("baseUrl");
  const ana = new ApiBrowser(baseUrl);
  await ana.signIn(ANA.email, ANA.password);
  const id = await createdGame(ana, {
    game: "generic",
    seats: 2,
    name: GAME_NAME,
    password: "secret-word",
  });
  const invite = await inviteOf(ana, id);
  return { link: `${baseUrl}/games/${id}?invite=${invite}`, ana, id };
}

/** "Continue with Google" or "Connect Google", then the choice on Google's page. */
async function throughGoogle(page: Page, label: string, choice: string): Promise<void> {
  await button(page, label).click();
  await page.getByRole("link", { name: choice, exact: true }).click();
}

async function expectOnlySessionCookie(player: Player): Promise<void> {
  const cookies = await player.context.cookies();
  expect(cookies.map(({ name }) => name)).toEqual(["better-auth.session_token"]);
  expect(cookies[0]?.httpOnly).toBe(true);
  expect(await player.page.evaluate("document.cookie")).toBe("");
}

async function setPassword(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Set a password", exact: true }).click();
  await heading(page, "Forgot your password?").waitFor();
  await page.getByLabel("Email", { exact: true }).fill(PROFILE.email);
  const before = printedSoFar();
  await button(page, "Email me a link").click();
  await page.goto(await linkInEmail(PROFILE.email, "Reset your password", before));
  await heading(page, "Choose a new password").waitFor();
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Repeat password", { exact: true }).fill(PASSWORD);
  await button(page, "Set password").click();
  await heading(page, "Sign in").waitFor();
  await page.getByLabel("Email", { exact: true }).fill(PROFILE.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Sign in").click();
  await header(page).getByRole("button", { name: USERNAME, exact: true }).waitFor();
}

async function openAccount(page: Page): Promise<void> {
  await page.goto(`${inject("baseUrl")}/account`);
  await heading(page, "Account").waitFor();
}

async function disconnectAndConnect(page: Page): Promise<void> {
  await openAccount(page);
  await button(page, "Disconnect Google").click();
  await throughGoogle(page, "Connect Google", PROFILE.email);
  await heading(page, "Account").waitFor();
  await expect.poll(() => button(page, "Disconnect Google").isEnabled()).toBe(true);
}

describe("Google sign-in from an invite link to disconnecting", () => {
  let browser: Browser;
  let newPlayer: Player;
  let canceller: Player;
  let unanswered: string[];
  let unansweredCancel: string[];

  beforeAll(async () => {
    browser = await chromium.launch();
    newPlayer = await openPlayer(browser);
    canceller = await openPlayer(browser);
    unanswered = await fakeGooglePage(newPlayer.context, [PROFILE]);
    unansweredCancel = await fakeGooglePage(canceller.context, [PROFILE]);
  });

  afterAll(async () => {
    await browser.close();
  });

  it(
    "[account.username-choose#invite] [page.privacy#google-cookie] a new player opens a private game's invite link, continues with Google and chooses a username, sees Join with no password field, sets a password, disconnects and connects Google; another cancels at Google",
    async () => {
      const { page } = newPlayer;
      const invite = await inviteLink();
      await page.goto(invite.link);
      await heading(page, "Sign in").waitFor();
      await throughGoogle(page, "Continue with Google", PROFILE.email);
      await heading(page, "Choose a username").waitFor();
      await page.getByLabel("Username", { exact: true }).fill(USERNAME);
      await button(page, "Continue").click();
      await heading(page, GAME_NAME).waitFor();
      await button(page, "Join").waitFor();
      expect(await page.getByLabel("Password", { exact: true }).count()).toBe(0);
      await expectOnlySessionCookie(newPlayer);

      await openAccount(page);
      expect(await button(page, "Disconnect Google").isDisabled()).toBe(true);
      await setPassword(page);
      await disconnectAndConnect(page);
      await expectOnlySessionCookie(newPlayer);

      await canceller.page.goto(`${inject("baseUrl")}/sign-in`);
      await throughGoogle(canceller.page, "Continue with Google", "Cancel");
      await heading(canceller.page, "Sign in").waitFor();
      await expect.poll(() => new URL(canceller.page.url()).search).toBe("");
      expect(await canceller.page.getByRole("alert").filter({ hasText: /\S/ }).count()).toBe(0);
      expect(await canceller.context.cookies()).toEqual([]);

      await invite.ana.leaveGame(invite.id);
      expect([...unanswered, ...unansweredCancel]).toEqual([]);
      expect(newPlayer.errors).toEqual([]);
      expect(canceller.errors).toEqual([]);
    },
    FLOW_TIMEOUT_MS,
  );
});
