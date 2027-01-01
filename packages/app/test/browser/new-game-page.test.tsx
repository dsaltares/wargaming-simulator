import {
  GAME_LIMIT_MESSAGE,
  GAME_NAME_MESSAGE,
  GAME_PASSWORD_MESSAGE,
} from "@wargaming/core/model/lobby.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi, type FakeApi, type FakeGame } from "./fake-api.ts";
import { ANA, expectLocation, goBack, openPage } from "./pages-helpers.tsx";

const NEW_GAME_PATH = "/games/new";
const CREATE_REQUEST = "POST /api/trpc/lobby.create";

const heading = () => page.getByRole("heading", { level: 1 });
const field = (label: string) => page.getByLabelText(label, { exact: true });
const createButton = () => page.getByRole("button", { name: "Create game", exact: true });
const radio = (name: string) => page.getByRole("radio", { name, exact: true });
const players = () => page.getByRole("list", { name: "Players" }).getByRole("listitem");
const formMessage = () => page.getByRole("main").getByRole("alert");

function anaWith(games: FakeGame[] = [], held?: string[]): FakeApi {
  return createFakeApi({ accounts: [ANA], signedInAs: ANA.email, games, held });
}

async function openForm(api: FakeApi): Promise<void> {
  await openPage(api, NEW_GAME_PATH);
  await expect.element(heading()).toHaveTextContent("New online game");
}

async function chooseOption(label: string, option: string): Promise<void> {
  await userEvent.click(field(label));
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
}

const creates = (api: FakeApi) => api.requests.filter((request) => request === CREATE_REQUEST);

async function expectNewGamePage(api: FakeApi, details: string): Promise<void> {
  await expect.element(page.getByText(details)).toBeVisible();
  await expectLocation(`/games/${api.games.at(-1)?.id}`);
}

function gamesOfAna(count: number): FakeGame[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `game-${index}`,
    game: "generic",
    name: null,
    seats: 2,
    players: ["Ana"],
  }));
}

describe("the New game form", () => {
  it("[lobby.create#public] Ana's Triumph! game called Friday battle opens its page, reading Friday battle, Triumph!, Public and 1 of 2 players, with Ana its only player", async () => {
    const api = anaWith();
    await openPage(api, "/games");
    await userEvent.click(page.getByRole("link", { name: "New game", exact: true }));
    await expect.element(heading()).toHaveTextContent("New online game");

    await chooseOption("Game", "Triumph!");
    await userEvent.fill(field("Name"), "Friday battle");
    await userEvent.click(createButton());

    await expectNewGamePage(api, "Triumph! · Public · 1 of 2 players");
    await expect.element(heading()).toHaveTextContent("Friday battle");
    expect(
      players()
        .elements()
        .map((item) => item.textContent),
    ).toEqual(["Ana"]);
  });

  it("[lobby.create#defaults] Create game with nothing changed makes a public Generic game with 1 of 2 players", async () => {
    const api = anaWith();
    await openForm(api);
    await expect.element(field("Game")).toHaveTextContent("Generic");
    await expect.element(field("Players")).toHaveTextContent("2");
    await expect.element(radio("Public")).toBeChecked();

    await userEvent.click(createButton());

    await expectNewGamePage(api, "Generic · Public · 1 of 2 players");
    expect(api.games.at(-1)?.password).toBeUndefined();
  });

  it("[lobby.create-players#generic] Players offers 2 to 8 for Generic, and choosing 4 makes a game with 1 of 4 players", async () => {
    const api = anaWith();
    await openForm(api);

    await userEvent.click(field("Players"));
    const offered = page
      .getByRole("option")
      .elements()
      .map((option) => option.textContent);
    expect(offered).toEqual(["2", "3", "4", "5", "6", "7", "8"]);
    await userEvent.click(page.getByRole("option", { name: "4", exact: true }));
    await userEvent.click(createButton());

    await expectNewGamePage(api, "Generic · Public · 1 of 4 players");
  });

  it("[lobby.create-players#triumph] after Generic for 4, choosing Triumph! hides Players and makes a game with 1 of 2 players", async () => {
    const api = anaWith();
    await openForm(api);
    await chooseOption("Players", "4");

    await chooseOption("Game", "Triumph!");
    await expect.element(field("Players")).not.toBeInTheDocument();
    await userEvent.click(createButton());

    await expectNewGamePage(api, "Triumph! · Public · 1 of 2 players");
  });

  it("[lobby.name#given] a name with spaces around is trimmed, and a 41-character one shows its message and isn't created", async () => {
    const api = anaWith();
    await openForm(api);
    await userEvent.fill(field("Name"), "x".repeat(41));
    await userEvent.click(createButton());

    await expect.element(page.getByText(GAME_NAME_MESSAGE)).toBeVisible();
    expect(creates(api)).toEqual([]);

    await userEvent.fill(field("Name"), "  Friday battle  ");
    await userEvent.click(createButton());

    await expectNewGamePage(api, "Generic · Public · 1 of 2 players");
    await expect.element(heading()).toHaveTextContent("Friday battle");
  });

  it("[lobby.private#length] an empty, a 3- and a 65-character password each show Use 4 to 64 characters, and no game is created", async () => {
    const api = anaWith();
    await openForm(api);
    await userEvent.click(radio("Private"));

    for (const password of ["", "abc", "x".repeat(65)]) {
      await userEvent.fill(field("Password"), password);
      await userEvent.click(createButton());
      await expect.element(page.getByText(GAME_PASSWORD_MESSAGE)).toBeVisible();
    }

    expect(creates(api)).toEqual([]);
    expect(api.games).toEqual([]);
  });

  it("shows every invalid field's message at once, and sends nothing", async () => {
    const api = anaWith();
    await openForm(api);
    await userEvent.fill(field("Name"), "x".repeat(41));
    await userEvent.click(radio("Private"));
    await userEvent.click(createButton());

    await expect.element(page.getByText(GAME_NAME_MESSAGE)).toBeVisible();
    await expect.element(page.getByText(GAME_PASSWORD_MESSAGE)).toBeVisible();
    expect(creates(api)).toEqual([]);
  });

  it("choosing Public again after typing a password creates a public game without it", async () => {
    const api = anaWith();
    await openForm(api);
    await userEvent.click(radio("Private"));
    await userEvent.fill(field("Password"), "swordfish");
    await userEvent.click(radio("Public"));
    await userEvent.click(createButton());

    await expectNewGamePage(api, "Generic · Public · 1 of 2 players");
    expect(api.games.at(-1)?.password).toBeUndefined();
    expect(api.outgoing.some(({ body }) => body.includes("swordfish"))).toBe(false);
  });

  it("[lobby.limit] the twenty-first game shows the limit's message and keeps what was typed", async () => {
    const api = anaWith(gamesOfAna(20));
    await openForm(api);
    await userEvent.fill(field("Name"), "Friday battle");
    await userEvent.click(createButton());

    await expect.element(formMessage()).toHaveTextContent(GAME_LIMIT_MESSAGE);
    await expect.element(field("Name")).toHaveValue("Friday battle");
    await expectLocation(NEW_GAME_PATH);
    expect(api.games).toHaveLength(20);
  });

  it("submits with Enter, once however often it is pressed while the request is pending", async () => {
    const api = anaWith([], [CREATE_REQUEST]);
    await openForm(api);
    await userEvent.click(field("Name"));
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{Enter}");
    await expect.element(createButton()).toBeDisabled();

    api.release();

    await expectNewGamePage(api, "Generic · Public · 1 of 2 players");
    expect(creates(api)).toEqual([CREATE_REQUEST]);
    expect(api.games).toHaveLength(1);
  });

  it("[lobby.name] hints Ana's game in the empty Name, and keeps the browser from offering the account's password", async () => {
    await openForm(anaWith());
    await expect.element(field("Name")).toHaveAttribute("placeholder", "Ana's game");

    await userEvent.click(radio("Private"));

    await expect.element(field("Password")).toHaveAttribute("autocomplete", "off");
    await expect.element(field("Password")).toHaveAttribute("name", "gamePassword");
  });

  it("Back from the new game's page doesn't return to the filled form", async () => {
    const api = anaWith();
    await openPage(api, "/games");
    await userEvent.click(page.getByRole("link", { name: "New game", exact: true }));
    await userEvent.click(createButton());
    await expectNewGamePage(api, "Generic · Public · 1 of 2 players");

    await goBack();

    await expectLocation("/games");
  });
});
