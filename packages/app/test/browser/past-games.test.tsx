import { type GameResult, resultPlayers } from "@wargaming/core/model/game-result.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { SERVER_UNREACHABLE_MESSAGE, TRY_AGAIN } from "#/logic/lobby-refresh.ts";
import { NO_PAST_GAMES, SHOW_MORE } from "#/logic/past-games.ts";
import { createFakeApi, type FakeApi, type FakeGame } from "./fake-api.ts";
import { ANA, expectLocation, goTo, openPage, submitSignIn } from "./pages-helpers.tsx";

const PAST_REQUEST = "GET /api/trpc/lobby.past";

const rows = () => page.getByRole("list", { name: "Past games" }).getByRole("listitem");
const showMore = () => page.getByRole("button", { name: SHOW_MORE });

function finished(
  players: string[],
  finishedAt: string,
  result: Pick<GameResult, "outcome"> & { winners?: string[] },
): GameResult {
  const choice =
    result.outcome === "won"
      ? { type: "won" as const, winners: result.winners ?? [] }
      : { type: "none" as const };
  return {
    outcome: result.outcome,
    players: resultPlayers(players, choice, players[0] ?? ""),
    finishedBy: players[0] ?? null,
    finishedAt,
  };
}

const DUEL: FakeGame = {
  id: "duel",
  game: "triumph",
  name: "Duel",
  seats: 2,
  players: ["Ana", "Bo"],
  result: finished(["Ana", "Bo"], "2027-01-01T12:00:00.000Z", { outcome: "won", winners: ["Bo"] }),
};
const SKIRMISH: FakeGame = {
  id: "skirmish",
  game: "generic",
  name: "Skirmish",
  seats: 2,
  players: ["Ana", "Bo"],
  result: finished(["Ana", "Bo"], "2027-01-02T12:00:00.000Z", { outcome: "drawn" }),
};
const SIEGE: FakeGame = {
  id: "siege",
  game: "generic",
  name: "Siege",
  seats: 2,
  players: ["Ana", "Bo"],
};

const PLAYERS = Array.from({ length: 8 }, (_, index) => `${"W".repeat(19)}${index}`);
const [ME = ""] = PLAYERS;

/** `count` games finished one a minute, the last one first on the page, with long names and eight players. */
function pastGames(count: number): FakeGame[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `game-${String(index).padStart(3, "0")}`,
    game: "generic",
    name: `${"M".repeat(40)} ${index}`,
    seats: 8,
    players: PLAYERS,
    result: finished(PLAYERS, new Date(Date.UTC(2027, 0, 1, 0, index)).toISOString(), {
      outcome: "won",
      winners: PLAYERS.slice(0, 7),
    }),
  }));
}

const rowNames = () =>
  rows()
    .elements()
    .map((row) => row.querySelector("a span")?.textContent);

/** Show more fails once, says so and keeps the rows and the focus; sent again twice while it loads, it asks once. */
async function showMoreFailsThenLoads(api: FakeApi): Promise<void> {
  api.goDown();
  await showMore().click();
  await expect.element(page.getByText(SERVER_UNREACHABLE_MESSAGE)).toBeVisible();
  expect(rows().elements()).toHaveLength(50);
  expect(document.activeElement).toBe(showMore().element());
  expect(page.getByRole("button", { name: TRY_AGAIN }).elements()).toHaveLength(0);

  api.goUp();
  api.hold([PAST_REQUEST]);
  const sent = api.requests.length;
  await userEvent.keyboard("{Enter}");
  await expect.poll(() => api.unanswered()).toBe(1);
  await userEvent.keyboard("{Enter}");
  await userEvent.keyboard("{Enter}");
  expect(api.requests.length - sent).toBe(1);
  api.release();
}

afterEach(async () => {
  await page.viewport(1280, 800);
});

describe("the page of past games", () => {
  it("[past.list#rows] [past.list#more] at 480 px from /games: tried again, 50 rows that fit, Show more failed and sent once, 60 rows, and newer on return", async () => {
    await page.viewport(480, 800);
    const api = createFakeApi({
      accounts: [{ ...ANA, username: ME }],
      signedInAs: ANA.email,
      games: [...pastGames(60), { ...SIEGE, players: [ME] }],
      down: [PAST_REQUEST],
    });
    await openPage(api, "/games");
    await page.getByRole("link", { name: "Past games" }).click();
    await expectLocation("/games/past");
    await expect.element(page.getByText(SERVER_UNREACHABLE_MESSAGE)).toBeVisible();
    expect(document.body.textContent).not.toContain(NO_PAST_GAMES);
    api.goUp();
    await page.getByRole("button", { name: TRY_AGAIN }).click();

    await expect.poll(() => rows().elements().length).toBe(50);
    await expect
      .element(rows().first().getByRole("link"))
      .toHaveAttribute("href", "/games/game-059");
    expect(rows().first().element().textContent).toContain(`and ${PLAYERS[6]} won`);
    expect(document.documentElement.scrollWidth).toBe(480);

    await showMoreFailsThenLoads(api);
    await expect.poll(() => rows().elements().length).toBe(60);
    await expect.element(page.getByText(SERVER_UNREACHABLE_MESSAGE)).not.toBeInTheDocument();
    await expect.element(showMore()).not.toBeInTheDocument();
    expect(new Set(rowNames()).size).toBe(60);
    expect(document.activeElement).toBe(rows().nth(50).getByRole("link").element());

    await goTo("/games");
    await expectLocation("/games");
    api.games.push({ ...DUEL, players: [ME, "Bo"] });
    await page.getByRole("link", { name: "Past games" }).click();
    await expect.poll(() => rowNames()[0]).toBe("Duel");
  });

  it("[past.list#access] /games/past signed out shows /sign-in, and once Ana signs in their past games", async () => {
    await openPage(createFakeApi({ accounts: [ANA], games: [DUEL, SKIRMISH] }), "/games/past");
    await expectLocation("/sign-in?next=%2Fgames%2Fpast");

    await submitSignIn(ANA.email, ANA.password);

    await expectLocation("/games/past");
    await expect.poll(rowNames).toEqual(["Skirmish", "Duel"]);
  });
});
