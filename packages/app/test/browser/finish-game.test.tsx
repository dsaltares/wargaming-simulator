import {
  ALREADY_FINISHED_MESSAGE,
  type GameResult,
  PLAYERS_CHANGED_MESSAGE,
} from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { FINISH_TITLE, RESULT_GROUP, WINNERS_GROUP } from "#/logic/finish-game.ts";
import { UNREACHABLE_MESSAGE } from "#/logic/form.ts";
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
const radio = (name: string) => dialog().getByRole("radio", { name, exact: true });
const winner = (name: string) =>
  dialog().getByRole("group", { name: WINNERS_GROUP }).getByRole("checkbox", { name });
const names = (role: "radio" | "checkbox") =>
  [...dialog().element().querySelectorAll(`[role="${role}"]`)].map(
    (item) => item.closest("div")?.textContent,
  );
const checked = () =>
  [...dialog().element().querySelectorAll('[aria-checked="true"]')].map(
    (item) => item.closest("div")?.textContent,
  );
// Behind a modal dialog the page is hidden from roles, so it is read straight from the document.
const pageText = () => document.querySelector("main")?.textContent ?? "";
const sent = (api: FakeApi) => api.requests.filter((one) => one === FINISH_REQUEST);

function game(id: string, players: string[], seats = players.length): FakeGame {
  return { id, game: "generic", name: id, seats, players };
}

function anaIn(...games: FakeGame[]): FakeApi {
  return createFakeApi({ accounts: [ANA, BO], signedInAs: ANA.email, games });
}

/** Waits for the page behind the dialog to be asked again. */
async function pageAskedAgain(api: FakeApi): Promise<void> {
  const asked = api.requests.filter((one) => one === GAME_REQUEST).length;
  await expect
    .poll(() => api.requests.filter((one) => one === GAME_REQUEST).length, FOLLOWS)
    .toBeGreaterThan(asked);
}

/** Holds the key as a person does: the radio group moves the focus, and checks, a moment after the key goes down. */
async function arrowDown(): Promise<void> {
  const before = document.activeElement;
  await userEvent.keyboard("{ArrowDown>}");
  await expect.poll(() => document.activeElement).not.toBe(before);
  await userEvent.keyboard("{/ArrowDown}");
}

async function tabTo(name: string): Promise<void> {
  for (let presses = 0; presses < 20 && document.activeElement?.textContent !== name; presses++) {
    await userEvent.keyboard("{Tab}");
  }
  await expect.element(button(name)).toHaveFocus();
}

describe("finishing a game on its page", () => {
  it("[result.finish#page] [result.finish#cancel] [result.finish#alone] by keyboard: not alone, Cancel forgets, Finish reads Bo won, Bo's page follows", async () => {
    const api = anaIn(game("solo", ["Ana"], 2), game("duel", ["Ana", "Bo"]));
    await openPage(api, "/games/solo");
    await expect.element(button("Leave")).toBeVisible();
    expect(button("Finish game…").elements()).toHaveLength(0);

    await openPage(api, "/games/duel");
    await tabTo("Finish game…");
    await userEvent.keyboard("{Enter}");
    await expect.element(dialog().getByRole("heading", { name: FINISH_TITLE })).toBeVisible();
    await expect.element(dialog().getByRole("radiogroup", { name: RESULT_GROUP })).toBeVisible();
    await expect.element(inDialog("Finish")).toBeDisabled();
    await expect.element(radio("Ana won")).toHaveFocus();
    await arrowDown();
    await expect.element(radio("Bo won")).toBeChecked();
    await userEvent.keyboard("{Tab}");
    await expect.element(inDialog("Cancel")).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(button("Finish game…")).toHaveFocus();
    expect(api.games[1]?.result).toBeUndefined();
    await userEvent.keyboard("{Enter}");
    await expect.element(inDialog("Finish")).toBeDisabled();
    expect(checked()).toEqual([]);

    await arrowDown();
    await userEvent.keyboard("{Tab}{Tab}");
    await expect.element(inDialog("Finish")).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(page.getByText("Bo won", { exact: true })).toBeVisible();
    await expect.element(page.getByText(/^Finished by Ana on /)).toBeVisible();
    const result = api.games[1]?.result;

    const bo = createFakeApi({
      accounts: [ANA, BO],
      signedInAs: BO.email,
      games: [game("duel", ["Ana", "Bo"])],
    });
    await openPage(bo, "/games/duel");
    await expect.element(button("Finish game…")).toBeVisible();
    if (bo.games[0] && result) {
      bo.games[0].result = result;
    }
    await expect.element(page.getByText("Bo won", { exact: true }), FOLLOWS).toBeVisible();
  });
});

describe("the results to choose from", () => {
  it("[result.choices#several] Ana and Cy of four win; boxes only under Win; eight long names fit at 480 px", async () => {
    const players = ["Ana", "Bo", "Cy", "Di"];
    const long = Array.from({ length: 8 }, (_, index) => `${"W".repeat(19)}${index}`);
    const api = anaIn(game("four", players));
    await openPage(api, "/games/four");
    await userEvent.click(button("Finish game…"));

    expect(names("radio")).toEqual(["Win", "Draw", "No result"]);
    expect(names("checkbox")).toEqual([]);
    await userEvent.click(radio("Win"));
    expect(names("checkbox")).toEqual(players);
    await expect.element(inDialog("Finish")).toBeDisabled();
    for (const player of players) {
      await userEvent.click(winner(player));
    }
    await expect.element(inDialog("Finish")).toBeDisabled();
    await userEvent.click(winner("Bo"));
    await userEvent.click(winner("Di"));
    await userEvent.click(radio("Draw"));
    expect(names("checkbox")).toEqual([]);
    await userEvent.click(radio("Win"));
    expect(checked()).toEqual(["Win", "Ana", "Cy"]);
    await userEvent.click(inDialog("Finish"));

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(page.getByText("Ana and Cy won", { exact: true })).toBeVisible();

    await page.viewport(480, 800);
    const crowded = createFakeApi({
      accounts: [{ ...BO, username: long[0] ?? "" }],
      signedInAs: BO.email,
      games: [game("eight", long)],
    });
    await openPage(crowded, "/games/eight");
    await userEvent.click(button("Finish game…"));
    await userEvent.click(radio("Win"));
    expect(names("checkbox")).toEqual(long);
    const box = dialog().element();
    expect(box.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
    expect(box.getBoundingClientRect().right).toBeLessThanOrEqual(480);
    expect(box.scrollWidth).toBe(box.clientWidth);
    expect(document.documentElement.scrollWidth).toBe(480);
    await page.viewport(1280, 800);
  });
});

const BO_DRAW: GameResult = {
  outcome: "drawn",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: false, conceded: false },
  ],
  finishedBy: "Bo",
  finishedAt: "2027-01-02T12:00:00.000Z",
};

describe("what the server answers", () => {
  it("[result.server#players-changed] [result.server#same-time] the dialog keeps its choice while the page follows; unreachable; sent once", async () => {
    const api = anaIn(game("skirmish", ["Ana", "Bo", "Cy"]));
    await openPage(api, "/games/skirmish");
    await userEvent.click(button("Finish game…"));
    await userEvent.click(radio("Win"));
    await userEvent.click(winner("Bo"));

    const skirmish = api.games[0];
    if (skirmish) {
      skirmish.players = ["Ana", "Bo"];
    }
    await pageAskedAgain(api);
    await expect.poll(() => pageText()).toContain("2 of 3 players");
    expect(checked()).toEqual(["Win", "Bo"]);
    await userEvent.click(inDialog("Finish"));
    await expect.element(dialog().getByRole("alert")).toHaveTextContent(PLAYERS_CHANGED_MESSAGE);
    expect(skirmish?.result).toBeUndefined();

    await userEvent.click(inDialog("Cancel"));
    await userEvent.click(button("Finish game…"));
    await userEvent.click(radio("Ana won"));
    api.goDown();
    await userEvent.click(inDialog("Finish"));
    await expect.element(dialog().getByRole("alert")).toHaveTextContent(UNREACHABLE_MESSAGE);
    expect(checked()).toEqual(["Ana won"]);
    api.goUp();

    api.hold([FINISH_REQUEST]);
    const before = sent(api).length;
    await expect.element(inDialog("Finish")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => sent(api)).toHaveLength(before + 1);
    await expect.element(inDialog("Finish")).toHaveAttribute("aria-disabled", "true");
    if (skirmish) {
      skirmish.result = BO_DRAW;
    }
    api.release();

    await expect.element(dialog().getByRole("alert")).toHaveTextContent(ALREADY_FINISHED_MESSAGE);
    await pageAskedAgain(api);
    await expect.poll(() => pageText()).toContain("Finished by Bo");
    await expect.element(dialog()).toBeVisible();
    expect(sent(api)).toHaveLength(before + 1);
    expect(skirmish?.result).toEqual(BO_DRAW);
  });
});
