import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeJson } from "@wargaming/core/codec.ts";
import { GameStateSchema } from "@wargaming/core/model/game-state.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import { type Browser, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  freePort,
  runSeed,
  type Started,
  startServer,
  stopServer,
  temporaryFolder,
} from "#test/support/spawn-server.ts";
import {
  holdsLiveClient,
  openPlayer,
  type Player,
  readHistory,
  readState,
  recordScripts,
  tableFramed,
} from "./browser.ts";
import { dragStand } from "./projection.ts";

// `yarn seed`'s accounts, which this file's own server's database holds.
const PASSWORD = "password1234";
const ANA = { email: "ana@example.com", username: "Ana" };
const BO = { email: "bo@example.com", username: "Bo" };
const TITLE = "Wargaming Simulator";
const STEP_TIMEOUT_MS = 90_000;
const SHOWN_WITHIN_MS = 1_000;
const STOPS_WITHIN_MS = 5_000;
const TOLERANCE_MM = 2;
const DATA_FOLDER = fileURLToPath(new URL("../../../../.data", import.meta.url));
// Where Ana drags the stand, from (0, 0): the first is `online.share#move`'s, and the last two are undone.
const FIRST_MOVE: Point = { x: 300, y: 0 };
const THIRD_MOVE: Point = { x: 0, y: 200 };
const MOVES: Point[] = [
  FIRST_MOVE,
  { x: 300, y: 200 },
  THIRD_MOVE,
  { x: -300, y: 200 },
  { x: -300, y: 0 },
];

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const FINISHED_BO_WON =
  "This game is finished (Bo won). You can look around, but not change the table.";
const CONCEDED_TEXT = "Ana won, Bo conceded";
// Where Bo drags the stand once the game is reopened.
const REOPENED_MOVE: Point = { x: 200, y: -100 };
const pathOf = (page: Page) => new URL(page.url()).pathname;

function dataFolderContents(): string[] {
  return existsSync(DATA_FOLDER) ? readdirSync(DATA_FOLDER).sort() : [];
}

/** Signs in on the page `/sign-in` is showing, and waits for the header to name the player. */
async function signIn(page: Page, { email, username }: { email: string; username: string }) {
  await heading(page, "Sign in").waitFor();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await button(page, "Sign in").click();
  await page.getByRole("banner").getByRole("button", { name: username, exact: true }).waitFor();
}

/** Creates a public game of `pack` from `/games/new` and returns its page's path. */
async function createGame(page: Page, baseUrl: string, name: string, pack: string) {
  await page.goto(`${baseUrl}/games/new`);
  await heading(page, "New online game").waitFor();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("combobox", { name: "Game" }).click();
  await page.getByRole("option", { name: pack, exact: true }).click();
  await button(page, "Create game").click();
  await heading(page, name).waitFor();
  return pathOf(page);
}

/** Opens the game's table by its address and waits until it is framed. */
async function openTable(page: Page, baseUrl: string, gamePath: string): Promise<void> {
  await page.goto(`${baseUrl}${gamePath}/table?lighting=basic`);
  await tableFramed(page);
}

async function standPosition(page: Page): Promise<Point | undefined> {
  return (await readState(page))?.stands[0]?.position;
}

function near(position: Point | undefined, target: Point): boolean {
  return (
    position !== undefined &&
    Math.abs(position.x - target.x) <= TOLERANCE_MM &&
    Math.abs(position.y - target.y) <= TOLERANCE_MM
  );
}

/** Drags the game's only stand from where it is to `to`, and waits for the table to show it there. */
async function moveStand(page: Page, to: Point): Promise<void> {
  const from = await standPosition(page);
  if (from === undefined) {
    throw new Error("The table has no stand");
  }
  const { step } = await readHistory(page);
  await dragStand(page, from, to);
  await expect.poll(async () => (await readHistory(page)).step).toBe(step + 1);
  expect(near(await standPosition(page), to)).toBe(true);
}

/** The game state on a table, as its canonical text. */
async function stateText(page: Page): Promise<string> {
  const state = await readState(page);
  if (state === undefined) {
    throw new Error("The page has no window.__wargaming test bridge");
  }
  return encodeJson(GameStateSchema, state);
}

/** Chooses `item` in the table's "Game" menu. */
async function chooseFromGameMenu(page: Page, item: string): Promise<void> {
  await button(page, "Game").click();
  await page.getByRole("menuitem", { name: new RegExp(`^${item}`) }).click();
}

/** Drags the stand of a table that can't be changed, and checks that nothing moved or was added. */
async function expectStandStays(page: Page, to: Point): Promise<void> {
  const from = await standPosition(page);
  if (from === undefined) {
    throw new Error("The table has no stand");
  }
  const { step } = await readHistory(page);
  await dragStand(page, from, to);
  expect((await readHistory(page)).step).toBe(step);
  expect(near(await standPosition(page), from)).toBe(true);
  expect(await button(page, "Undo").isEnabled()).toBe(false);
}

/** Reopens the finished game on the page showing it, and waits for the page of an unfinished game. */
async function reopen(page: Page): Promise<void> {
  await button(page, "Reopen game").click();
  await page
    .getByRole("dialog", { name: "Reopen this game?" })
    .getByRole("button", { name: "Reopen", exact: true })
    .click();
  await button(page, "Finish game…").waitFor();
}

async function leave(page: Page): Promise<void> {
  await button(page, "Leave").click();
  await page
    .getByRole("dialog", { name: "Leave this game?" })
    .getByRole("button", { name: "Leave" })
    .click();
  await heading(page, "Online games").waitFor();
}

// Chromium logs each attempt to reconnect while the server is down, which the app can't prevent.
const REFUSED = /^WebSocket connection to '.*' failed: .*ERR_CONNECTION_REFUSED$/;

/** Forgets the refused connections `player` logged since it had logged `since` errors. */
function forgetRefusals(player: Player, since: number): void {
  const later = player.errors.splice(since);
  player.errors.push(...later.filter((error) => !REFUSED.test(error)));
}

/** Records the table's messages from the server, leaving out the connection's keep-alives. */
function recordTableMessages(page: Page): string[] {
  const messages: string[] = [];
  page.on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      const text = String(payload);
      if (text !== "PING" && text !== "PONG") {
        messages.push(text);
      }
    });
  });
  return messages;
}

// One flow, in steps that share its players, its game and its server, which it restarts.
describe("a shared table from the game's page to leaving it, on the production build", () => {
  const dataBefore = dataFolderContents();
  let folder: string;
  let databaseUrl: string;
  let port: string;
  let baseUrl: string;
  let server: Started;
  let browser: Browser;
  let ana: Player;
  let bo: Player;
  let gamePath: string;
  let boHeard: string[];

  async function start(): Promise<void> {
    server = await startServer({ port, betterAuthUrl: baseUrl, databaseUrl });
  }

  beforeAll(async () => {
    folder = temporaryFolder();
    databaseUrl = join(folder, "db.sqlite");
    port = String(await freePort());
    baseUrl = `http://localhost:${port}`;
    expect((await runSeed({ databaseUrl })).code).toBe(0);
    await start();
    browser = await chromium.launch();
    ana = await openPlayer(browser);
    bo = await openPlayer(browser);
  });

  afterAll(async () => {
    await browser?.close();
    await stopServer(server.child);
    rmSync(folder, { recursive: true, force: true });
  });

  it(
    "[online.open#alone] Open table on Ana's new Triumph! game shows the toolbar and a 960 × 640 mm table with its deployment zones, and only then loads the WebSocket client",
    async () => {
      const scripts = recordScripts(ana.page);
      await ana.page.goto(`${baseUrl}/sign-in`);
      await signIn(ana.page, ANA);
      const triumphPath = await createGame(ana.page, baseUrl, "E2E Triumph!", "Triumph!");
      await ana.page.waitForLoadState("networkidle");
      const before = [...scripts];

      await link(ana.page, "Open table").click();
      await tableFramed(ana.page);

      expect(pathOf(ana.page)).toBe(`${triumphPath}/table`);
      await ana.page.getByRole("toolbar").waitFor();
      const state = await readState(ana.page);
      expect(state?.table).toMatchObject({ width: 960, depth: 640 });
      expect(state?.deployment?.zones.length).toBeGreaterThan(0);
      expect(await holdsLiveClient(ana.page, before)).toBe(false);
      expect(await holdsLiveClient(ana.page, scripts)).toBe(true);
      await ana.page.goto(`${baseUrl}${triumphPath}`);
      await leave(ana.page);
    },
    STEP_TIMEOUT_MS,
  );

  it(
    "[page.addresses#shared-table] Ana's table opened directly, and again with Back after Game page, is shown with the title and no console errors",
    async () => {
      gamePath = await createGame(ana.page, baseUrl, "E2E shared table", "Generic");

      await openTable(ana.page, baseUrl, gamePath);
      expect(await ana.page.title()).toBe(TITLE);
      expect(await ana.page.getByRole("banner").count()).toBe(0);
      await button(ana.page, "Game").click();
      await ana.page.getByRole("menuitem", { name: /^Game page/ }).click();
      await heading(ana.page, "E2E shared table").waitFor();
      await ana.page.goBack();
      await tableFramed(ana.page);

      expect(pathOf(ana.page)).toBe(`${gamePath}/table`);
      expect(await ana.page.title()).toBe(TITLE);
      expect(ana.errors).toEqual([]);
    },
    STEP_TIMEOUT_MS,
  );

  it(
    "[online.share#move] Bo, sent to the game's page until they join, rolls dice that Ana sees; Ana drags the stand to (300, 0), and within 1 second Bo's table has it there",
    async () => {
      boHeard = recordTableMessages(bo.page);
      await bo.page.goto(`${baseUrl}/sign-in`);
      await signIn(bo.page, BO);
      await bo.page.goto(`${baseUrl}${gamePath}/table`);
      await button(bo.page, "Join").click();
      await link(bo.page, "Open table").waitFor();
      await openTable(bo.page, baseUrl, gamePath);

      await button(bo.page, "Dice").click();
      await bo.page
        .getByRole("complementary", { name: "Dice" })
        .getByRole("button", { name: "Roll", exact: true })
        .click();
      await expect.poll(async () => (await readState(ana.page))?.rolls.length).toBe(1);
      await expect.poll(async () => (await readState(bo.page))?.rolls.length).toBe(1);
      expect((await readState(bo.page))?.rolls).toEqual((await readState(ana.page))?.rolls);

      await moveStand(ana.page, FIRST_MOVE);
      const moved = performance.now();
      await expect
        .poll(async () => near(await standPosition(bo.page), FIRST_MOVE), { interval: 50 })
        .toBe(true);
      expect(performance.now() - moved).toBeLessThan(SHOWN_WITHIN_MS);
    },
    STEP_TIMEOUT_MS,
  );

  it(
    "[online.persist#restart] after five moves, two undone by Bo, the server stops within 5 seconds of SIGTERM, and once started again both tables reconnect with three moves and two to redo, as the same text",
    async () => {
      for (const to of MOVES.slice(1)) {
        await moveStand(ana.page, to);
      }
      await expect.poll(async () => (await readHistory(bo.page)).step).toBe(MOVES.length + 1);
      await button(bo.page, "Undo").click();
      await expect.poll(async () => (await readHistory(ana.page)).step).toBe(MOVES.length);
      await button(bo.page, "Undo").click();
      await expect.poll(async () => near(await standPosition(ana.page), THIRD_MOVE)).toBe(true);
      const logged = { ana: ana.errors.length, bo: bo.errors.length };
      const exited = new Promise<number | null>((resolve) => server.child.once("exit", resolve));
      const stopped = performance.now();

      server.child.kill("SIGTERM");

      expect(await exited).toBe(0);
      expect(performance.now() - stopped).toBeLessThan(STOPS_WITHIN_MS);
      await ana.page.getByText(/^Reconnecting…/).waitFor();
      await bo.page.getByText(/^Reconnecting…/).waitFor();
      await start();
      for (const player of [ana, bo]) {
        await player.page.getByText(/^Reconnecting…/).waitFor({ state: "detached" });
        // The roll and five moves, the last two undone.
        expect(await readHistory(player.page)).toMatchObject({ step: 4 });
        expect((await readHistory(player.page)).commands).toHaveLength(6);
        expect(near(await standPosition(player.page), THIRD_MOVE)).toBe(true);
        expect(await button(player.page, "Redo").isEnabled()).toBe(true);
      }
      expect(await stateText(bo.page)).toBe(await stateText(ana.page));
      forgetRefusals(ana, logged.ana);
      forgetRefusals(bo, logged.bo);
    },
    STEP_TIMEOUT_MS,
  );

  it(
    '[result.menu#items] Ana chooses Game, Finish game…, Bo won and Finish: Ana\'s table stays open, within 1 second Bo reads "Ana finished the game: Bo won", and neither table can move the stand',
    async () => {
      await chooseFromGameMenu(ana.page, "Finish game…");
      const dialog = ana.page.getByRole("dialog", { name: "Finish game" });
      await dialog.getByRole("radio", { name: "Bo won", exact: true }).click();
      await dialog.getByRole("button", { name: "Finish", exact: true }).click();
      const finished = performance.now();

      await bo.page.getByText("Ana finished the game: Bo won", { exact: true }).waitFor();
      expect(performance.now() - finished).toBeLessThan(SHOWN_WITHIN_MS);
      for (const player of [ana, bo]) {
        await player.page.getByText(FINISHED_BO_WON, { exact: true }).waitFor();
        await expectStandStays(player.page, REOPENED_MOVE);
      }
      expect(pathOf(ana.page)).toBe(`${gamePath}/table`);
      await button(ana.page, "Game").click();
      expect(await ana.page.getByRole("menuitem", { name: /^Finish game…/ }).count()).toBe(0);
      await ana.page.keyboard.press("Escape");
    },
    STEP_TIMEOUT_MS,
  );

  it(
    '[result.live#finish] Ana reopens the game on its page: Bo reads "Ana reopened the game" and moves the stand, which Ana\'s table shows after Back',
    async () => {
      await chooseFromGameMenu(ana.page, "Game page");
      await heading(ana.page, "E2E shared table").waitFor();
      await reopen(ana.page);

      await bo.page.getByText("Ana reopened the game", { exact: true }).waitFor();
      await moveStand(bo.page, REOPENED_MOVE);
      await ana.page.goBack();
      await tableFramed(ana.page);
      await expect.poll(async () => near(await standPosition(ana.page), REOPENED_MOVE)).toBe(true);
    },
    STEP_TIMEOUT_MS,
  );

  it(
    '[result.concede#two] Bo chooses Game, Concede… and confirms "Concede this game? Ana wins.": both tables read that the game is finished with "Ana won, Bo conceded"',
    async () => {
      await chooseFromGameMenu(bo.page, "Concede…");
      await bo.page
        .getByRole("dialog", { name: "Concede this game? Ana wins." })
        .getByRole("button", { name: "Concede", exact: true })
        .click();

      await ana.page.getByText(`Bo finished the game: ${CONCEDED_TEXT}`, { exact: true }).waitFor();
      for (const player of [ana, bo]) {
        await player.page
          .getByText(
            `This game is finished (${CONCEDED_TEXT}). You can look around, but not change the table.`,
            { exact: true },
          )
          .waitFor();
      }
    },
    STEP_TIMEOUT_MS,
  );

  it(
    "[page.addresses#past-games] Ana opens /games/past and the finished game's page directly: each shows itself with the title and no console errors; Ana then reopens the game and its table",
    async () => {
      await ana.page.goto(`${baseUrl}/games/past`);
      await heading(ana.page, "Past games").waitFor();
      const row = ana.page.getByRole("list", { name: "Past games" }).getByRole("listitem");
      await expect.poll(() => row.count()).toBe(1);
      expect(await row.textContent()).toContain("E2E shared table");
      expect(await row.textContent()).toContain(CONCEDED_TEXT);
      expect(await ana.page.title()).toBe(TITLE);

      await ana.page.goto(`${baseUrl}${gamePath}`);
      await heading(ana.page, "E2E shared table").waitFor();
      await ana.page.getByText(CONCEDED_TEXT, { exact: true }).waitFor();
      expect(await ana.page.title()).toBe(TITLE);
      expect(ana.errors).toEqual([]);

      await reopen(ana.page);
      await bo.page.getByText(/^This game is finished/).waitFor({ state: "detached" });
      await openTable(ana.page, baseUrl, gamePath);
    },
    STEP_TIMEOUT_MS,
  );

  it(
    "[online.access#left] Bo leaves in another tab: their table shows the game's page with Join, and hears nothing of Ana's next move; nothing was written to .data/",
    async () => {
      const gamePage = await bo.context.newPage();
      await gamePage.goto(`${baseUrl}${gamePath}`);
      await leave(gamePage);

      await button(bo.page, "Join").waitFor();
      expect(pathOf(bo.page)).toBe(gamePath);
      const heard = boHeard.length;
      expect(heard).toBeGreaterThan(0);
      await moveStand(ana.page, { x: 0, y: -200 });

      expect(boHeard.slice(heard)).toEqual([]);
      expect(ana.errors).toEqual([]);
      expect(bo.errors).toEqual([]);
      expect(dataFolderContents()).toEqual(dataBefore);
    },
    STEP_TIMEOUT_MS,
  );
});
