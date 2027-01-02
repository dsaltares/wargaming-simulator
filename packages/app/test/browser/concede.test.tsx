import {
  ALREADY_FINISHED_MESSAGE,
  type GameResult,
  PLAYERS_CHANGED_MESSAGE,
} from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi, type FakeAccount, type FakeApi, type FakeGame } from "./fake-api.ts";
import { ANA, openPage } from "./pages-helpers.tsx";

const BO: FakeAccount = {
  email: "bo@example.com",
  password: "correct horse battery",
  username: "Bo",
};

const FINISH_REQUEST = "POST /api/trpc/lobby.finish";
const GAME_REQUEST = "GET /api/trpc/lobby.game";
// The page asks again every 5 seconds.
const FOLLOWS = { timeout: 6_000 };

const dialog = () => page.getByRole("dialog");
const button = (name: string) => page.getByRole("button", { name, exact: true });
const inDialog = (name: string) => dialog().getByRole("button", { name, exact: true });
// Behind a modal dialog the page is hidden from roles, so it is read straight from the document.
const pageText = () => document.querySelector("main")?.textContent ?? "";
const sent = (api: FakeApi) => api.requests.filter((one) => one === FINISH_REQUEST);

const BO_DRAW: GameResult = {
  outcome: "drawn",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: false, conceded: false },
  ],
  finishedBy: "Bo",
  finishedAt: "2027-01-02T12:00:00.000Z",
};

function game(id: string, players: string[]): FakeGame {
  return { id, game: "generic", name: id, seats: 3, players };
}

async function pageAskedAgain(api: FakeApi): Promise<void> {
  const asked = api.requests.filter((one) => one === GAME_REQUEST).length;
  await expect
    .poll(() => api.requests.filter((one) => one === GAME_REQUEST).length, FOLLOWS)
    .toBeGreaterThan(asked);
}

async function tabTo(name: string): Promise<void> {
  for (let presses = 0; presses < 20 && document.activeElement?.textContent !== name; presses++) {
    await userEvent.keyboard("{Tab}");
  }
  await expect.element(button(name)).toHaveFocus();
}

describe("conceding on a game's page", () => {
  it("[result.concede#two] [result.concede#cancel] [result.concede#three] by keyboard: none with three, Cancel keeps the game, the players changing or Bo finishing first is shown, sent once, then Bo won, Ana conceded", async () => {
    const api = createFakeApi({
      accounts: [ANA, BO],
      signedInAs: ANA.email,
      games: [game("trio", ["Ana", "Bo", "Cy"]), game("duel", ["Ana", "Bo"])],
    });
    const duel = api.games[1] ?? game("missing", []);
    await openPage(api, "/games/trio");
    await expect.element(button("Finish game…")).toBeVisible();
    expect(button("Concede…").elements()).toHaveLength(0);

    await openPage(api, "/games/duel");
    await tabTo("Concede…");
    await userEvent.keyboard("{Enter}");
    await expect
      .element(dialog().getByRole("heading", { name: "Concede this game? Bo wins." }))
      .toBeVisible();
    await expect.element(inDialog("Cancel")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(button("Concede…")).toHaveFocus();
    expect(sent(api)).toHaveLength(0);
    expect(duel.result).toBeUndefined();

    await userEvent.keyboard("{Enter}");
    duel.players = ["Ana"];
    await userEvent.keyboard("{Tab}{Enter}");
    await expect.element(dialog().getByRole("alert")).toHaveTextContent(PLAYERS_CHANGED_MESSAGE);
    expect(duel.result).toBeUndefined();

    await userEvent.keyboard("{Escape}");
    duel.players = ["Ana", "Bo"];
    await openPage(api, "/games/duel");
    await userEvent.click(button("Concede…"));
    api.hold([FINISH_REQUEST]);
    const before = sent(api).length;
    await userEvent.keyboard("{Tab}");
    await expect.element(inDialog("Concede")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => sent(api)).toHaveLength(before + 1);
    await expect.element(inDialog("Concede")).toHaveAttribute("aria-disabled", "true");
    duel.result = BO_DRAW;
    api.release();
    await expect.element(dialog().getByRole("alert")).toHaveTextContent(ALREADY_FINISHED_MESSAGE);
    await pageAskedAgain(api);
    await expect.poll(() => pageText()).toContain("Finished by Bo");
    await expect.element(dialog()).toBeVisible();
    expect(sent(api)).toHaveLength(before + 1);
    expect(duel.result).toEqual(BO_DRAW);

    await userEvent.keyboard("{Escape}");
    delete duel.result;
    await openPage(api, "/games/duel");
    await userEvent.click(button("Concede…"));
    await userEvent.click(inDialog("Concede"));
    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(page.getByText("Bo won, Ana conceded", { exact: true })).toBeVisible();
  });
});
