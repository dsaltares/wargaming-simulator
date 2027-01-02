import { type GameResult, REOPEN_LIMIT_MESSAGE } from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { REMOVE_KEPT, REMOVE_LAST_WARNING } from "#/logic/finished-game.ts";
import { UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import { GAME_NOT_FOUND } from "#/logic/game-page.ts";
import { createFakeApi, type FakeAccount, type FakeApi, type FakeGame } from "./fake-api.ts";
import { ANA, expectLocation, openPage } from "./pages-helpers.tsx";

const BO: FakeAccount = {
  email: "bo@example.com",
  password: "correct horse battery",
  username: "Bo",
};

const BO_WON: GameResult = {
  outcome: "won",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: true, conceded: false },
  ],
  finishedBy: "Ana",
  finishedAt: "2027-01-02T12:00:00.000Z",
};

const FRIDAY_BATTLE: FakeGame = {
  id: "friday",
  game: "triumph",
  name: "Friday battle",
  seats: 2,
  players: ["Ana", "Bo"],
  result: BO_WON,
};
const GAME_PATH = "/games/friday";
const REOPEN_REQUEST = "POST /api/trpc/lobby.reopen";
const LEAVE_REQUEST = "POST /api/trpc/lobby.leave";
const GAME_REQUEST = "GET /api/trpc/lobby.game";
// The page asks again every 5 seconds.
const FOLLOWS = { timeout: 6_000 };

const main = () => page.getByRole("main");
const dialog = () => page.getByRole("dialog");
const button = (name: string) => page.getByRole("button", { name, exact: true });
const inDialog = (name: string) => dialog().getByRole("button", { name, exact: true });
const players = () => page.getByRole("list", { name: "Players" }).getByRole("listitem");

function boIn(game: FakeGame): FakeApi {
  return createFakeApi({ accounts: [ANA, BO], signedInAs: BO.email, games: [game] });
}

const actions = () =>
  [...main().element().querySelectorAll("a, button")].map((action) => action.textContent);

/** Presses Enter on `name`, reached with Tab from the top of the page. */
async function pressWithKeyboard(name: string): Promise<void> {
  (document.activeElement as HTMLElement | null)?.blur();
  for (let presses = 0; presses < 20 && document.activeElement?.textContent !== name; presses++) {
    await userEvent.keyboard("{Tab}");
  }
  await expect.element(button(name)).toHaveFocus();
  await userEvent.keyboard("{Enter}");
}

/** Presses the focused confirmation twice before the server answers: it is sent once, and then answered. */
async function confirmTwice(api: FakeApi, name: string, request: string): Promise<void> {
  const before = sent(api, request).length;
  api.hold([request]);
  await expect.element(inDialog(name)).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await userEvent.keyboard("{Enter}");
  await expect.poll(() => sent(api, request).length).toBe(before + 1);
  await expect.element(inDialog(name)).toHaveAttribute("aria-disabled", "true");
  api.release();
}

/** Tabs from Cancel to `name` and presses it while the server can't be reached: the dialog says so. */
async function confirmUnreachable(api: FakeApi, name: string): Promise<void> {
  api.goDown();
  await expect.element(inDialog("Cancel")).toHaveFocus();
  await userEvent.keyboard("{Tab}");
  await expect.element(inDialog(name)).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await expect.element(dialog().getByRole("alert")).toHaveTextContent(UNREACHABLE_MESSAGE);
  await expect.element(inDialog(name)).toHaveFocus();
  api.goUp();
}

const sent = (api: FakeApi, request: string) => api.requests.filter((one) => one === request);

describe("a finished game's page", () => {
  it("[result.page#player] Bo reads Friday battle, Triumph!, Bo won, who finished it and when, Ana and Bo, with only its three buttons; it follows a reopening, also behind an open dialog", async () => {
    const api = boIn(FRIDAY_BATTLE);
    await openPage(api, GAME_PATH);

    await expect.element(page.getByRole("heading", { name: "Friday battle" })).toBeVisible();
    await expect.element(main().getByText("Triumph!", { exact: true })).toBeVisible();
    await expect.element(main().getByText("Bo won", { exact: true })).toBeVisible();
    await expect.element(main().getByText("Finished by Ana on 2 January 2027")).toBeVisible();
    expect(
      players()
        .elements()
        .map((item) => item.textContent),
    ).toEqual(["Ana", "Bo"]);
    expect(actions()).toEqual(["Open table", "Reopen game", "Remove from my games"]);
    expect(main().element().textContent).not.toMatch(/of 2 players|Copy invite link/);

    await userEvent.click(button("Remove from my games"));
    const asked = sent(api, GAME_REQUEST).length;
    delete api.games[0]?.result;
    await expect.poll(() => sent(api, GAME_REQUEST).length, FOLLOWS).toBeGreaterThan(asked);
    await expect.element(dialog()).toBeVisible();
    await expect.element(dialog().getByText(REMOVE_KEPT)).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await expect.element(button("Leave")).toBeVisible();
    expect(button("Reopen game").elements()).toHaveLength(0);
  });
});

describe("reopening it", () => {
  it("[result.reopen#limit] with the keyboard alone: an unreachable server and the limit of 20 show in the dialog, one request at a time, and then the game is reopened", async () => {
    const fillers: FakeGame[] = Array.from({ length: 20 }, (_, index) => ({
      id: `filler-${index}`,
      game: "generic",
      name: null,
      seats: 3,
      players: ["Ana"],
    }));
    const api = createFakeApi({
      accounts: [ANA, BO],
      signedInAs: BO.email,
      games: [FRIDAY_BATTLE, ...fillers],
    });
    await openPage(api, GAME_PATH);
    await pressWithKeyboard("Reopen game");

    await confirmUnreachable(api, "Reopen");
    await confirmTwice(api, "Reopen", REOPEN_REQUEST);
    await expect.element(dialog().getByRole("alert")).toHaveTextContent(REOPEN_LIMIT_MESSAGE);
    // One that failed, and one sent once though pressed twice.
    expect(sent(api, REOPEN_REQUEST)).toHaveLength(2);
    expect(api.games[0]?.result).toEqual(BO_WON);

    api.games.splice(1, 1);
    await userEvent.keyboard("{Enter}");

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(button("Leave")).toBeVisible();
    await expect.element(main().getByText("Triumph! · Public · 2 of 2 players")).toBeVisible();
    expect(api.games[0]?.result).toBeUndefined();
  });
});

describe("removing it", () => {
  it("[result.remove#last] with the keyboard alone: the dialog says it will be deleted, a failure shows, one request at a time, and then /games/past opens and its address reads Game not found", async () => {
    const api = boIn({ ...FRIDAY_BATTLE, players: ["Bo"] });
    await openPage(api, GAME_PATH);
    await pressWithKeyboard("Remove from my games");

    await expect.element(dialog().getByText(REMOVE_LAST_WARNING)).toBeVisible();
    await confirmUnreachable(api, "Remove");
    expect(api.games).toHaveLength(1);
    await confirmTwice(api, "Remove", LEAVE_REQUEST);

    await expectLocation("/games/past");
    // One that failed, and one sent once though pressed twice.
    expect(sent(api, LEAVE_REQUEST)).toHaveLength(2);
    expect(api.games).toEqual([]);
    await openPage(api, GAME_PATH);
    await expect.element(page.getByRole("heading", { name: GAME_NOT_FOUND })).toBeVisible();
  });
});
