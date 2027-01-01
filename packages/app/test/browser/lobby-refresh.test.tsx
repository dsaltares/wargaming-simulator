import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { GAME_NOT_FOUND } from "#/logic/game-page.ts";
import { LOBBY_REFRESH_MS, SERVER_RETRYING_MESSAGE } from "#/logic/lobby-refresh.ts";
import { createFakeApi, type FakeApi, type FakeGame } from "./fake-api.ts";
import { ANA, expectLocation, openPage } from "./pages-helpers.tsx";

const DUEL: FakeGame = { id: "duel", game: "triumph", name: "Duel", seats: 2, players: ["Ana"] };
const SKIRMISH: FakeGame = {
  id: "skirmish",
  game: "generic",
  name: "Skirmish",
  seats: 3,
  players: ["Bo"],
};
const LIST_REQUEST = "GET /api/trpc/lobby.list";
const GAME_REQUEST = "GET /api/trpc/lobby.game";

const openGames = () => page.getByRole("region", { name: "Open games", exact: true });
const message = () => page.getByText(SERVER_RETRYING_MESSAGE);
const dialog = () => page.getByRole("dialog");
const players = () => page.getByRole("list", { name: "Players" }).getByRole("listitem");

function anaWith(games: FakeGame[], options: { down?: string[] } = {}): FakeApi {
  return createFakeApi({ accounts: [ANA], signedInAs: ANA.email, games, ...options });
}

const countOf = (api: FakeApi, request: string) =>
  api.requests.filter((sent) => sent === request).length;

/** The next refresh: once the server has answered everything, the interval passes, and its request is answered. */
async function nextRefresh(api: FakeApi, request: string): Promise<void> {
  await expect.poll(() => api.unanswered()).toBe(0);
  const before = countOf(api, request);
  vi.advanceTimersByTime(LOBBY_REFRESH_MS);
  await expect.poll(() => countOf(api, request)).toBeGreaterThan(before);
  await expect.poll(() => api.unanswered()).toBe(0);
}

function setTabVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, "visibilityState");
});

describe("the games pages keep up with the others", () => {
  it("[lobby.refresh#joined] once Bo joins, Ana's open game page shows Bo and 2 of 2 players at the next refresh, without a reload", async () => {
    const api = anaWith([DUEL]);
    await openPage(api, "/games/duel");
    await expect.element(page.getByText("Triumph! · Public · 1 of 2 players")).toBeVisible();
    const heading = page.getByRole("heading", { level: 1 }).element();

    api.games[0]?.players.push("Bo");
    await nextRefresh(api, GAME_REQUEST);

    await expect.element(page.getByText("Triumph! · Public · 2 of 2 players")).toBeVisible();
    expect(
      players()
        .elements()
        .map((item) => item.textContent),
    ).toEqual(["Ana", "Bo"]);
    expect(page.getByRole("heading", { level: 1 }).element()).toBe(heading);
  });

  it("[lobby.refresh#hidden] a hidden /games sends nothing for a minute, and asks at once when shown", async () => {
    const api = anaWith([SKIRMISH]);
    await openPage(api, "/games");
    await expect.element(openGames().getByRole("link")).toBeVisible();

    setTabVisibility("hidden");
    const sentBefore = api.requests.length;
    for (let second = 0; second < 60; second += 1) {
      vi.advanceTimersByTime(1000);
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(api.requests.slice(sentBefore)).toEqual([]);

    const listsBefore = countOf(api, LIST_REQUEST);
    setTabVisibility("visible");

    await expect.poll(() => countOf(api, LIST_REQUEST)).toBe(listsBefore + 1);
  });

  it("[lobby.refresh#unreachable] while every request fails the row stays and the message shows; it goes after the first success", async () => {
    const api = anaWith([SKIRMISH]);
    await openPage(api, "/games");
    await expect.element(openGames().getByRole("link")).toBeVisible();
    expect(message().elements()).toHaveLength(0);

    api.goDown();
    await nextRefresh(api, LIST_REQUEST);

    await expect.element(message()).toBeVisible();
    await expect.element(openGames().getByRole("link")).toHaveAttribute("href", "/games/skirmish");
    await nextRefresh(api, LIST_REQUEST);
    await expect.element(message()).toBeVisible();

    api.goUp();
    await nextRefresh(api, LIST_REQUEST);

    await expect.element(message()).not.toBeInTheDocument();
    await expect.element(openGames().getByRole("link")).toBeVisible();
  });

  it("[lobby.refresh] shows the message when the very first load fails, and it goes by itself", async () => {
    const api = anaWith([SKIRMISH], { down: [LIST_REQUEST] });
    await openPage(api, "/games");

    await expect.element(message()).toBeVisible();
    expect(countOf(api, LIST_REQUEST)).toBe(1);

    api.goUp();
    await nextRefresh(api, LIST_REQUEST);

    await expect.element(openGames().getByRole("link")).toBeVisible();
    await expect.element(message()).not.toBeInTheDocument();
  });

  it("[lobby.refresh] an offline browser shows the message, and recovers when it is back online", async () => {
    const api = anaWith([SKIRMISH]);
    await openPage(api, "/games");
    await expect.element(openGames().getByRole("link")).toBeVisible();

    api.goDown();
    window.dispatchEvent(new Event("offline"));
    await nextRefresh(api, LIST_REQUEST);

    await expect.element(message()).toBeVisible();

    api.goUp();
    window.dispatchEvent(new Event("online"));
    await nextRefresh(api, LIST_REQUEST);

    await expect.element(message()).not.toBeInTheDocument();
    await expect.element(openGames().getByRole("link")).toBeVisible();
  });

  it("leaving /games stops its requests", async () => {
    const api = anaWith([SKIRMISH]);
    await openPage(api, "/games");
    await userEvent.click(openGames().getByRole("link"));
    await expectLocation("/games/skirmish");
    await expect.element(page.getByRole("heading", { name: "Skirmish" })).toBeVisible();
    const lists = countOf(api, LIST_REQUEST);
    const games = countOf(api, GAME_REQUEST);

    vi.advanceTimersByTime(60_000);

    await expect.poll(() => countOf(api, GAME_REQUEST)).toBeGreaterThan(games);
    expect(countOf(api, LIST_REQUEST)).toBe(lists);
  });

  it("[lobby.refresh] a page left open on a game that is deleted changes to Game not found", async () => {
    const api = anaWith([DUEL]);
    await openPage(api, "/games/duel");
    await expect.element(page.getByRole("heading", { name: "Duel" })).toBeVisible();

    api.games.splice(0, 1);
    await nextRefresh(api, GAME_REQUEST);

    await expect.element(page.getByRole("heading", { name: GAME_NOT_FOUND })).toBeVisible();
  });

  it("[lobby.access] a session that ends sends the player to sign in, and back here afterwards", async () => {
    const api = anaWith([SKIRMISH]);
    await openPage(api, "/games");
    await expect.element(openGames().getByRole("link")).toBeVisible();

    api.endSession();
    await nextRefresh(api, LIST_REQUEST);

    await expectLocation("/sign-in?next=%2Fgames");
    expect(message().elements()).toHaveLength(0);
  });

  it("a refresh leaves an open Leave dialog open, with the focus where it was", async () => {
    const api = anaWith([{ ...DUEL, seats: 3 }]);
    await openPage(api, "/games/duel");
    await userEvent.click(page.getByRole("button", { name: "Leave", exact: true }));
    const cancel = dialog().getByRole("button", { name: "Cancel", exact: true });
    await expect.element(cancel).toHaveFocus();

    api.games[0]?.players.push("Bo");
    await nextRefresh(api, GAME_REQUEST);
    await expect.element(page.getByText("Triumph! · Public · 2 of 3 players")).toBeInTheDocument();

    await expect.element(dialog()).toBeVisible();
    await expect.element(cancel).toHaveFocus();
  });
});
