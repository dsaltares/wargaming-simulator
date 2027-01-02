import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import { NO_GAMES_OF_MINE } from "#/logic/game-lists.ts";
import { COPIED, COPY_REFUSED, GAME_NOT_FOUND, LAST_PLAYER_WARNING } from "#/logic/game-page.ts";
import { createFakeApi, type FakeAccount, type FakeApi, type FakeGame } from "./fake-api.ts";
import { ANA, expectLocation, openPage } from "./pages-helpers.tsx";

const BO: FakeAccount = {
  email: "bo@example.com",
  password: "correct horse battery",
  username: "Bo",
};

const DUEL: FakeGame = { id: "duel", game: "triumph", name: "Duel", seats: 2, players: ["Ana"] };
const DUEL_PATH = "/games/duel";
const LEAVE_REQUEST = "POST /api/trpc/lobby.leave";

const heading = () => page.getByRole("heading", { level: 1 });
const players = () => page.getByRole("list", { name: "Players" }).getByRole("listitem");
const leaveButton = () => page.getByRole("button", { name: "Leave", exact: true });
const openTableLink = () => page.getByRole("link", { name: "Open table", exact: true });
const copyButton = () => page.getByRole("button", { name: "Copy invite link", exact: true });
const dialog = () => page.getByRole("dialog");
const copyStatus = () => page.getByRole("main").getByRole("status");
const confirmLeave = () => dialog().getByRole("button", { name: "Leave", exact: true });
const cancelLeave = () => dialog().getByRole("button", { name: "Cancel", exact: true });

const playerNames = () =>
  players()
    .elements()
    .map((item) => item.textContent);

function anaIn(game: FakeGame): FakeApi {
  return createFakeApi({ accounts: [ANA, BO], signedInAs: ANA.email, games: [game] });
}

async function openLeaveDialog(api: FakeApi): Promise<void> {
  await openPage(api, DUEL_PATH);
  await userEvent.click(leaveButton());
  await expect.element(dialog()).toBeVisible();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a game's page", () => {
  it("[lobby.game-page#player] Ana first sees Leave, Copy invite link and Open table; once Bo joined, a reload shows Ana, Bo, 2 of 2 players, Open table and Leave without Copy invite link", async () => {
    const api = anaIn(DUEL);
    await openPage(api, DUEL_PATH);

    await expect.element(heading()).toHaveTextContent("Duel");
    await expect.element(page.getByText("Triumph! · Public · 1 of 2 players")).toBeVisible();
    await expect.element(leaveButton()).toBeVisible();
    await expect.element(copyButton()).toBeVisible();
    await expect.element(openTableLink()).toHaveAttribute("href", "/games/duel/table");

    api.games[0]?.players.push("Bo");
    await openPage(api, DUEL_PATH);

    await expect.element(page.getByText("Triumph! · Public · 2 of 2 players")).toBeVisible();
    expect(playerNames()).toEqual(["Ana", "Bo"]);
    await expect.element(openTableLink()).toBeVisible();
    await expect.element(leaveButton()).toBeVisible();
    await expect.element(copyButton()).not.toBeInTheDocument();
  });

  it("[lobby.game-page#missing] /games/nope reads Game not found, and its link opens /games", async () => {
    await openPage(anaIn(DUEL), "/games/nope");

    await expect.element(heading()).toHaveTextContent(GAME_NOT_FOUND);
    await userEvent.click(page.getByRole("link", { name: "Go to the online games" }));

    await expectLocation("/games");
  });

  it("[lobby.game-page] shows a visitor the game's details, without Open table, Leave or the invite link", async () => {
    const api = createFakeApi({
      accounts: [ANA, BO],
      signedInAs: BO.email,
      games: [{ ...DUEL, password: "swordfish" }],
    });
    await openPage(api, DUEL_PATH);

    await expect.element(page.getByText("Triumph! · Private · 1 of 2 players")).toBeVisible();
    expect(playerNames()).toEqual(["Ana"]);
    expect(leaveButton().elements()).toHaveLength(0);
    expect(copyButton().elements()).toHaveLength(0);
    expect(openTableLink().elements()).toHaveLength(0);
  });
});

describe("Copy invite link", () => {
  it("[lobby.invite] copies the game's link at the app's address and announces Copied", async () => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    await openPage(anaIn(DUEL), DUEL_PATH);

    await userEvent.click(copyButton());

    await expect.element(copyStatus()).toHaveTextContent(COPIED);
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/games/duel?invite=invite-duel`,
    );
  });

  it("doesn't claim the link was copied when the browser refuses, and shows the link instead", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new DOMException("Denied"));
    await openPage(anaIn(DUEL), DUEL_PATH);

    await userEvent.click(copyButton());

    const status = copyStatus();
    await expect
      .element(status)
      .toHaveTextContent(`${COPY_REFUSED} ${window.location.origin}/games/duel?invite=invite-duel`);
    expect(status.element().textContent).not.toContain(COPIED);
  });

  it("[lobby.invite] shows the link to copy by hand where the browser has no clipboard", async () => {
    vi.spyOn(Navigator.prototype, "clipboard", "get").mockReturnValue(undefined as never);
    await openPage(anaIn(DUEL), DUEL_PATH);

    await userEvent.click(copyButton());

    await expect
      .element(copyStatus())
      .toHaveTextContent(`${COPY_REFUSED} ${window.location.origin}/games/duel?invite=invite-duel`);
  });
});

describe("Leave", () => {
  it("[lobby.leave#creator] [result.leave-hint#two] Ana leaves the game Bo joined, told to use Concede: /games shows it isn't in My games, and its page shows Bo alone", async () => {
    const api = anaIn({ ...DUEL, players: ["Ana", "Bo"] });
    await openLeaveDialog(api);

    expect(dialog().element().textContent).not.toContain(LAST_PLAYER_WARNING);
    await expect
      .element(dialog().getByText(/Leaving records no result\. To give up, use Concede\.$/))
      .toBeVisible();
    await userEvent.click(confirmLeave());

    await expectLocation("/games");
    const myGames = page.getByRole("region", { name: "My games", exact: true });
    await expect.element(myGames.getByText(NO_GAMES_OF_MINE)).toBeVisible();
    await openPage(api, DUEL_PATH);
    await expect.element(page.getByText("Triumph! · Public · 1 of 2 players")).toBeVisible();
    expect(playerNames()).toEqual(["Bo"]);
  });

  it("[lobby.leave#last] the dialog says the game will be deleted, and afterwards its address reads Game not found", async () => {
    const api = anaIn(DUEL);
    await openLeaveDialog(api);

    await expect.element(dialog().getByText(LAST_PLAYER_WARNING)).toBeVisible();
    expect(dialog().element().textContent).not.toContain("Leaving records no result.");
    await userEvent.click(confirmLeave());

    await expectLocation("/games");
    await openPage(api, DUEL_PATH);
    await expect.element(heading()).toHaveTextContent(GAME_NOT_FOUND);
  });

  it("[lobby.leave#cancel] Cancel closes the dialog on the game's page, and Ana is still in the game", async () => {
    const api = anaIn(DUEL);
    await openLeaveDialog(api);

    await userEvent.click(cancelLeave());

    await expect.element(dialog()).not.toBeInTheDocument();
    await expectLocation(DUEL_PATH);
    await expect.element(heading()).toHaveTextContent("Duel");
    expect(api.requests).not.toContain(LEAVE_REQUEST);
    expect(api.games[0]?.players).toEqual(["Ana"]);
  });

  it("can be used with the keyboard alone, and Escape closes it", async () => {
    const api = anaIn(DUEL);
    await openPage(api, DUEL_PATH);
    await expect.element(leaveButton()).toBeVisible();
    leaveButton().element().focus();

    await userEvent.keyboard("{Enter}");
    await expect.element(cancelLeave()).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(leaveButton()).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    await expect.element(cancelLeave()).toHaveFocus();
    await userEvent.keyboard("{Tab}");
    await expect.element(confirmLeave()).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expectLocation("/games");
    expect(api.games).toEqual([]);
  });

  it("a failed Leave shows a message in the dialog, changes nothing, and is forgotten once the dialog closes", async () => {
    const api = anaIn(DUEL);
    await openLeaveDialog(api);
    api.goDown();

    await userEvent.click(confirmLeave());

    await expect.element(dialog().getByRole("alert")).toHaveTextContent(UNREACHABLE_MESSAGE);
    await expectLocation(DUEL_PATH);
    expect(api.games[0]?.players).toEqual(["Ana"]);

    await userEvent.click(cancelLeave());
    await userEvent.click(leaveButton());
    await expect.element(dialog().getByRole("alert")).toHaveTextContent("");
  });

  it("can't be sent twice at once", async () => {
    const api = createFakeApi({
      accounts: [ANA],
      signedInAs: ANA.email,
      games: [DUEL],
      held: [LEAVE_REQUEST],
    });
    await openLeaveDialog(api);

    const confirm = confirmLeave().element() as HTMLButtonElement;
    confirm.click();
    confirm.click();
    await expect.poll(() => api.requests).toContain(LEAVE_REQUEST);
    await expect.element(confirmLeave()).toHaveAttribute("aria-disabled", "true");
    api.release();

    await expectLocation("/games");
    expect(api.requests.filter((request) => request === LEAVE_REQUEST)).toHaveLength(1);
  });
});
