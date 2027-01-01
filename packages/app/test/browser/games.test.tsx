import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { createFakeApi, type FakeAccount, type FakeGame } from "./fake-api.ts";
import { ANA, expectLocation, openPage, submitSignIn } from "./pages-helpers.tsx";

const NO_GAMES_OF_MINE = "You aren't in any games yet.";
const NO_OPEN_GAMES = "No open games. Create one and invite a friend.";

const BO: FakeAccount = {
  email: "bo@example.com",
  password: "correct horse battery",
  username: "Bo",
};
const CY: FakeAccount = {
  email: "cy@example.com",
  password: "correct horse battery",
  username: "Cy",
};

const list = (name: string) => page.getByRole("region", { name, exact: true });
const rows = (name: string) => list(name).getByRole("listitem");

const SKIRMISH: FakeGame = {
  id: "skirmish",
  game: "generic",
  name: "Skirmish",
  seats: 3,
  players: ["Ana", "Bo"],
};
const DUEL: FakeGame = {
  id: "duel",
  game: "triumph",
  name: "Duel",
  seats: 2,
  players: ["Ana"],
  password: "swordfish",
};
const FULL: FakeGame = {
  id: "full",
  game: "triumph",
  name: "Full",
  seats: 2,
  players: ["Ana", "Bo"],
};

describe("the games page", () => {
  it("[lobby.access#signed-out] /games signed out shows /sign-in?next=%2Fgames, and signing in as Ana opens /games", async () => {
    await openPage(createFakeApi({ accounts: [ANA] }), "/games");
    await expectLocation("/sign-in?next=%2Fgames");

    await submitSignIn(ANA.email, ANA.password);

    await expectLocation("/games");
    await expect.element(list("My games")).toBeVisible();
  });

  it('[lobby.open-games#rows] Cy sees "Duel" with Triumph!, Ana, 1 of 2 players and the lock, then "Skirmish" with Generic, Ana, Bo, 2 of 3 players and no lock', async () => {
    const api = createFakeApi({
      accounts: [ANA, BO, CY],
      signedInAs: CY.email,
      games: [SKIRMISH, DUEL, FULL],
    });
    await openPage(api, "/games");

    await expect.poll(() => rows("Open games").elements().length).toBe(2);
    const [duel, skirmish] = rows("Open games").elements();
    expect(duel?.textContent).toBe("DuelPrivateTriumph! · 1 of 2 playersAna");
    expect(skirmish?.textContent).toBe("SkirmishGeneric · 2 of 3 playersAna, Bo");
    await expect
      .element(rows("Open games").first().getByRole("link"))
      .toHaveAttribute("href", "/games/duel");
    await expect
      .element(rows("Open games").nth(1).getByRole("link"))
      .toHaveAttribute("href", "/games/skirmish");
  });

  it(`[lobby.open-games#empty] Ana, in the only game, sees "${NO_OPEN_GAMES}"`, async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email, games: [DUEL] });
    await openPage(api, "/games");

    await expect
      .element(list("Open games").getByText(NO_OPEN_GAMES, { exact: true }))
      .toBeVisible();
    await expect.element(rows("My games").getByText("Duel", { exact: true })).toBeVisible();
  });

  it(`[lobby.my-games#empty] a player in no game sees "${NO_GAMES_OF_MINE}"`, async () => {
    const api = createFakeApi({ accounts: [ANA, CY], signedInAs: CY.email, games: [DUEL] });
    await openPage(api, "/games");

    await expect
      .element(list("My games").getByText(NO_GAMES_OF_MINE, { exact: true }))
      .toBeVisible();
  });

  it("the lock reads Private to screen readers, and the lists come under headings", async () => {
    const api = createFakeApi({ accounts: [ANA, CY], signedInAs: CY.email, games: [DUEL] });
    await openPage(api, "/games");

    await expect.element(page.getByRole("heading", { name: "My games", level: 2 })).toBeVisible();
    await expect.element(page.getByRole("heading", { name: "Open games", level: 2 })).toBeVisible();
    await expect.element(page.getByRole("link", { name: /^Duel Private/ })).toBeVisible();
  });

  it("nothing reads as empty while the lists load", async () => {
    const api = createFakeApi({
      accounts: [ANA],
      signedInAs: ANA.email,
      held: ["GET /api/trpc/lobby.list"],
    });
    await openPage(api, "/games");

    await expect.element(list("My games")).toBeVisible();
    await expect.poll(() => api.requests).toContain("GET /api/trpc/lobby.list");
    expect(document.body.textContent).not.toContain(NO_GAMES_OF_MINE);
    expect(document.body.textContent).not.toContain(NO_OPEN_GAMES);

    api.release();

    await expect.element(list("My games").getByText(NO_GAMES_OF_MINE)).toBeVisible();
  });

  it("long names and eight players fit at 480 px", async () => {
    await page.viewport(480, 800);
    const players = Array.from({ length: 8 }, (_, index) => `${"W".repeat(19)}${index}`);
    const crowded: FakeGame = {
      id: "crowded",
      game: "generic",
      name: "M".repeat(40),
      seats: 8,
      players,
      password: "swordfish",
    };
    const api = createFakeApi({
      accounts: [{ ...ANA, username: players[0] ?? "" }],
      signedInAs: ANA.email,
      games: [crowded],
    });
    await openPage(api, "/games");

    await expect.element(rows("My games")).toBeVisible();
    const row = rows("My games").element().getBoundingClientRect();
    expect(row.left).toBeGreaterThanOrEqual(0);
    expect(row.right).toBeLessThanOrEqual(480);
    expect(document.documentElement.scrollWidth).toBe(480);
    await page.viewport(1280, 800);
  });
});
