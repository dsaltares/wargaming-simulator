import { type GameResult, resultPlayers } from "@wargaming/core/model/game-result.ts";
import { GAME_LIMIT_MESSAGE } from "@wargaming/core/model/lobby.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { TOO_MANY_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import { GAME_FINISHED, GAME_FULL, GAME_NOT_FOUND, WRONG_PASSWORD } from "#/logic/game-page.ts";
import { createFakeApi, type FakeAccount, type FakeApi, type FakeGame } from "./fake-api.ts";
import { ANA, expectLocation, openPage, submitSignIn } from "./pages-helpers.tsx";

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

const DUEL: FakeGame = { id: "duel", game: "triumph", name: "Duel", seats: 2, players: ["Ana"] };
const PRIVATE_DUEL: FakeGame = { ...DUEL, password: "swordfish", inviteToken: "secret-token" };
const DUEL_PATH = "/games/duel";
const INVITE_PATH = "/games/duel?invite=secret-token";
const JOIN_REQUEST = "POST /api/trpc/lobby.join";

const players = () => page.getByRole("list", { name: "Players" }).getByRole("listitem");
const joinButton = () => page.getByRole("button", { name: "Join", exact: true });
const leaveButton = () => page.getByRole("button", { name: "Leave", exact: true });
const passwordField = () => page.getByLabelText("Password", { exact: true });
const formMessage = () => page.getByRole("main").getByRole("alert");

const playerNames = () =>
  players()
    .elements()
    .map((item) => item.textContent);

function boVisits(game: FakeGame, extra: Partial<Parameters<typeof createFakeApi>[0]> = {}) {
  return createFakeApi({ accounts: [ANA, BO, CY], signedInAs: BO.email, games: [game], ...extra });
}

async function joinWith(password: string): Promise<void> {
  await userEvent.fill(passwordField(), password);
  await userEvent.click(joinButton());
}

async function expectBoJoined(api: FakeApi): Promise<void> {
  await expect.element(leaveButton()).toBeVisible();
  expect(playerNames()).toEqual(["Ana", "Bo"]);
  expect(api.games[0]?.players).toEqual(["Ana", "Bo"]);
}

describe("joining a game", () => {
  it("[lobby.join#public] Bo opens Ana's public game from Open games and joins: its page shows Ana, Bo, 2 of 2 players and Leave, and it is in Bo's My games", async () => {
    const api = boVisits(DUEL);
    await openPage(api, "/games");
    await userEvent.click(
      page.getByRole("region", { name: "Open games", exact: true }).getByRole("link"),
    );
    await expectLocation(DUEL_PATH);
    expect(passwordField().elements()).toHaveLength(0);

    await userEvent.click(joinButton());

    await expect.element(page.getByText("Triumph! · Public · 2 of 2 players")).toBeVisible();
    await expectBoJoined(api);
    await openPage(api, "/games");
    const myGames = page.getByRole("region", { name: "My games", exact: true });
    await expect.element(myGames.getByRole("link")).toHaveAttribute("href", DUEL_PATH);
  });

  it("[lobby.join#full] Cy opens a Triumph! game with two players: it reads This game is full and has no Join", async () => {
    await openPage(
      createFakeApi({
        accounts: [ANA, BO, CY],
        signedInAs: CY.email,
        games: [{ ...DUEL, players: ["Ana", "Bo"] }],
      }),
      DUEL_PATH,
    );

    await expect.element(page.getByText(GAME_FULL)).toBeVisible();
    expect(joinButton().elements()).toHaveLength(0);
  });

  it("[lobby.join] changes to This game is full without a reload when the last seat has gone first", async () => {
    const api = boVisits(DUEL);
    await openPage(api, DUEL_PATH);
    await expect.element(joinButton()).toBeVisible();
    api.games[0]?.players.push("Cy");

    await userEvent.click(joinButton());

    await expect.element(page.getByText("Triumph! · Public · 2 of 2 players")).toBeVisible();
    await expect.element(page.getByText(GAME_FULL)).toBeVisible();
    expect(joinButton().elements()).toHaveLength(0);
    expect(playerNames()).toEqual(["Ana", "Cy"]);
  });
});

describe("joining a private game", () => {
  it("[lobby.join-private#right] Swordfish shows Wrong password and Bo isn't in the game; swordfish puts them in it", async () => {
    const api = boVisits(PRIVATE_DUEL);
    await openPage(api, DUEL_PATH);

    await joinWith("Swordfish");

    await expect.element(page.getByText(WRONG_PASSWORD)).toBeVisible();
    await expect.element(passwordField()).toHaveAttribute("aria-invalid", "true");
    expect(api.games[0]?.players).toEqual(["Ana"]);

    await joinWith("swordfish");

    await expectBoJoined(api);
  });

  it("asks for the password in a field the browser doesn't fill or save as the account's, with its message announced", async () => {
    await openPage(boVisits(PRIVATE_DUEL), DUEL_PATH);

    await expect.element(passwordField()).toHaveAttribute("type", "password");
    await expect.element(passwordField()).toHaveAttribute("autocomplete", "off");
    await joinWith("wrong");

    const message = page.getByText(WRONG_PASSWORD);
    await expect.element(message).toHaveAttribute("aria-live", "polite");
    await expect.element(passwordField()).toHaveAccessibleDescription(WRONG_PASSWORD);
  });

  it("[lobby.guesses] shows Too many attempts. Try again later. after five wrong passwords", async () => {
    const api = boVisits(PRIVATE_DUEL);
    await openPage(api, DUEL_PATH);
    for (const guess of ["one1", "two2", "three", "four", "five"]) {
      await joinWith(guess);
      await expect.element(page.getByText(WRONG_PASSWORD)).toBeVisible();
    }

    await joinWith("swordfish");

    await expect.element(formMessage()).toHaveTextContent(TOO_MANY_MESSAGE);
    expect(api.games[0]?.players).toEqual(["Ana"]);
  });
});

describe("a finished game", () => {
  const Skirmish: FakeGame = {
    id: "duel",
    game: "generic",
    name: "Skirmish",
    seats: 3,
    players: ["Ana", "Bo"],
    inviteToken: "secret-token",
  };

  const Draw: GameResult = {
    outcome: "drawn",
    players: resultPlayers(Skirmish.players, { type: "drawn" }, "Ana"),
    finishedBy: "Ana",
    finishedAt: "2027-01-02T12:00:00.000Z",
  };

  function cyVisits(game: FakeGame): FakeApi {
    return createFakeApi({ accounts: [ANA, BO, CY], signedInAs: CY.email, games: [game] });
  }

  async function expectFinishedPage(): Promise<void> {
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(GAME_FINISHED);
    await expect
      .element(page.getByRole("link", { name: "Go to the online games" }))
      .toHaveAttribute("href", "/games");
    expect(joinButton().elements()).toHaveLength(0);
    const text = page.getByRole("main").element().textContent;
    for (const hidden of ["Skirmish", "Ana", "Bo"]) {
      expect(text).not.toContain(hidden);
    }
  }

  it("[result.private#visitor] Cy doesn't find Skirmish under Open games, and its page and invite link read This game is finished, without Join", async () => {
    const api = cyVisits({ ...Skirmish, result: Draw });
    await openPage(api, "/games");
    await expect
      .element(page.getByRole("region", { name: "Open games", exact: true }))
      .toBeVisible();
    expect(page.getByRole("main").element().textContent).not.toContain("Skirmish");

    await openPage(api, DUEL_PATH);
    await expectFinishedPage();
    await openPage(api, INVITE_PATH);
    await expectFinishedPage();
  });

  it("[result.private#join] Cy clicks Join right after Ana finished the game: Cy isn't in it, and the page reads This game is finished", async () => {
    const api = cyVisits(Skirmish);
    await openPage(api, DUEL_PATH);
    await expect.element(joinButton()).toBeVisible();
    const skirmish = api.games[0];
    if (skirmish) {
      skirmish.result = Draw;
    }

    await userEvent.click(joinButton());

    await expectFinishedPage();
    expect(api.games[0]?.players).toEqual(["Ana", "Bo"]);
  });
});

describe("joining through an invite link", () => {
  it("[lobby.invite#private] Bo opens the link to Ana's private game and joins: no password was asked for, and the address no longer holds the secret", async () => {
    const api = boVisits(PRIVATE_DUEL);
    await openPage(api, INVITE_PATH);
    await expect.element(joinButton()).toBeVisible();
    expect(passwordField().elements()).toHaveLength(0);

    await userEvent.click(joinButton());

    await expectBoJoined(api);
    await expectLocation(DUEL_PATH);
    expect(api.outgoing.some(({ body }) => body.includes("secret-token"))).toBe(true);
  });

  it("[lobby.invite#sign-in] signed out, the link leads through sign-in back to the game's page, with Join and no password field", async () => {
    await openPage(createFakeApi({ accounts: [ANA, BO], games: [PRIVATE_DUEL] }), INVITE_PATH);
    await expectLocation(`/sign-in?next=${encodeURIComponent(INVITE_PATH)}`);

    await submitSignIn(BO.email, BO.password);

    await expectLocation(INVITE_PATH);
    await expect.element(joinButton()).toBeVisible();
    expect(passwordField().elements()).toHaveLength(0);
  });
});

describe("a Join that adds nobody", () => {
  it("[lobby.limit] shows the limit of 20 games", async () => {
    const mine = Array.from({ length: 20 }, (_, index) => ({
      id: `mine-${index}`,
      game: "generic" as const,
      name: null,
      seats: 2,
      players: ["Bo"],
    }));
    const api = createFakeApi({
      accounts: [ANA, BO],
      signedInAs: BO.email,
      games: [DUEL, ...mine],
    });
    await openPage(api, DUEL_PATH);

    await userEvent.click(joinButton());

    await expect.element(formMessage()).toHaveTextContent(GAME_LIMIT_MESSAGE);
    expect(api.games[0]?.players).toEqual(["Ana"]);
  });

  it("[lobby.game-page] changes to Game not found when the game was deleted before Join", async () => {
    const api = boVisits(DUEL);
    await openPage(api, DUEL_PATH);
    await expect.element(joinButton()).toBeVisible();
    api.games.splice(0);

    await userEvent.click(joinButton());

    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(GAME_NOT_FOUND);
    expect(joinButton().elements()).toHaveLength(0);
  });

  it("says the server can't be reached when it doesn't answer", async () => {
    const api = boVisits(DUEL);
    await openPage(api, DUEL_PATH);
    await expect.element(joinButton()).toBeVisible();
    api.goDown();

    await userEvent.click(joinButton());

    await expect.element(formMessage()).toHaveTextContent(UNREACHABLE_MESSAGE);
    expect(api.games[0]?.players).toEqual(["Ana"]);
  });

  it("can't be sent twice at once", async () => {
    const api = boVisits(DUEL, { held: [JOIN_REQUEST] });
    await openPage(api, DUEL_PATH);
    await expect.element(joinButton()).toBeVisible();

    const join = joinButton().element() as HTMLButtonElement;
    join.click();
    join.click();
    await expect.poll(() => api.requests).toContain(JOIN_REQUEST);
    await expect.element(joinButton()).toBeDisabled();
    api.release();

    await expect.element(leaveButton()).toBeVisible();
    expect(api.requests.filter((request) => request === JOIN_REQUEST)).toHaveLength(1);
  });
});
