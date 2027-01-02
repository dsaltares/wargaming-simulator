import { GAME_LIMIT_MESSAGE } from "@wargaming/core/model/lobby.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Browser } from "#test/support/browser.ts";
import { advanceMinutes, DAY_0, fakeDate } from "#test/support/clock.ts";
import {
  createdGame,
  dataOf,
  insertDraw,
  insertGame,
  insertUser,
  joinResult,
  LobbySchema,
} from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

const FinishedSchema = z.strictObject({
  result: z.enum(["finished", "players-changed", "already-finished", "invalid", "not-a-player"]),
});

const ReopenedSchema = z.strictObject({
  result: z.enum(["reopened", "too-many-games", "not-finished", "not-a-player"]),
});

type Players = { running: TestApp; ana: Browser; bo: Browser; cy: Browser; di: Browser };

async function startWithPlayers(): Promise<Players> {
  const running = await startTestApp();
  app = running;
  return {
    running,
    ana: await playerBrowser(running, "ana@example.com", "Ana"),
    bo: await playerBrowser(running, "bo@example.com", "Bob"),
    cy: await playerBrowser(running, "cy@example.com", "Cyd"),
    di: await playerBrowser(running, "di@example.com", "Dan"),
  };
}

async function finishResult(browser: Browser, input: Record<string, unknown>) {
  return (await dataOf(await browser.finishGame(input), FinishedSchema)).result;
}

async function reopenResult(browser: Browser, id: string) {
  return (await dataOf(await browser.reopenGame(id), ReopenedSchema)).result;
}

/** A game of `creator` and then `others`, in that order. */
async function gameOf(creator: Browser, others: Browser[], seats = 2): Promise<string> {
  const id = await createdGame(creator, { game: "generic", seats });
  for (const other of others) {
    await joinResult(other, { id });
  }
  return id;
}

/** Everything the database keeps of the games, their players and their results. */
async function gamesState(running: TestApp) {
  const { db } = running;
  return {
    games: await db.selectFrom("games").selectAll().orderBy("id").execute(),
    players: await db.selectFrom("gamePlayers").selectAll().orderBy("gameId").execute(),
    results: await db.selectFrom("gameResults").selectAll().orderBy("gameId").execute(),
    copies: await db
      .selectFrom("gameResultPlayers")
      .selectAll()
      .orderBy("gameId")
      .orderBy("position")
      .execute(),
  };
}

function resultPlayersOf(running: TestApp, id: string) {
  return running.db
    .selectFrom("gameResultPlayers")
    .leftJoin("users", "users.id", "gameResultPlayers.userId")
    .select(["users.username", "won", "conceded"])
    .where("gameId", "=", id)
    .orderBy("position")
    .execute();
}

async function userIdOf(running: TestApp, username: string): Promise<string> {
  const user = await running.db
    .selectFrom("users")
    .select("id")
    .where("username", "=", username)
    .executeTakeFirstOrThrow();
  return user.id;
}

async function playerIdsOf(running: TestApp, gameId: string): Promise<string[]> {
  const rows = await running.db
    .selectFrom("gamePlayers")
    .select("userId")
    .where("gameId", "=", gameId)
    .execute();
  return rows.map(({ userId }) => userId);
}

/** Puts `username` in `count` unfinished games of someone else's, written straight into the database. */
async function fillGames(running: TestApp, username: string, count: number): Promise<string[]> {
  const userId = await userIdOf(running, username);
  const other = await insertUser(running.db, `Other${username}`);
  const ids = Array.from({ length: count }, (_, index) => `filler-${index}`);
  for (const id of ids) {
    await insertGame(running.db, { id, seats: 3, createdAt: DAY_0.toISOString() }, [other, userId]);
  }
  return ids;
}

const DRAW = { type: "drawn" };

describe("what the server refuses", () => {
  it("[result.server#refused] refuses strangers, wrong winners and conceding with three, and changes neither game", async () => {
    const { running, ana, bo, cy, di } = await startWithPlayers();
    const unfinished = await gameOf(ana, [bo, cy], 3);
    const finished = await gameOf(ana, [bo]);
    await finishResult(ana, { id: finished, players: ["Ana", "Bob"], result: DRAW });
    const before = await gamesState(running);
    const players = ["Ana", "Bob", "Cyd"];
    const won = (winners: string[]) => ({
      id: unfinished,
      players,
      result: { type: "won", winners },
    });
    const stranger = new Browser(running.url, running.publicUrl);

    const statuses = [
      (await stranger.finishGame(won(["Bob"]))).status,
      (await stranger.reopenGame(finished)).status,
    ];
    const answers = [
      await finishResult(di, won(["Bob"])),
      await finishResult(ana, won([])),
      await finishResult(ana, won(players)),
      await finishResult(ana, won(["Dan"])),
      await finishResult(ana, { id: unfinished, players, result: { type: "conceded" } }),
      await reopenResult(cy, finished),
    ];

    expect(statuses).toEqual([401, 401]);
    expect(answers).toEqual([
      "not-a-player",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
      "not-a-player",
    ]);
    expect(await gamesState(running)).toEqual(before);
  });

  it("[result.server#players-changed] answers players-changed when a player left or the order differs, and doesn't finish the game", async () => {
    const { running, ana, bo, cy } = await startWithPlayers();
    const id = await gameOf(ana, [bo, cy], 3);
    const shown = ["Ana", "Bob", "Cyd"];
    await cy.leaveGame(id);

    const answers = [
      await finishResult(ana, { id, players: shown, result: { type: "won", winners: ["Bob"] } }),
      await finishResult(ana, { id, players: ["Bob", "Ana"], result: DRAW }),
    ];

    expect(answers).toEqual(["players-changed", "players-changed"]);
    expect((await gamesState(running)).results).toEqual([]);
  });

  it("[result.server#same-time] answers already-finished to a second finish, and keeps the first result", async () => {
    fakeDate();
    const { running, ana, bo } = await startWithPlayers();
    const id = await gameOf(ana, [bo]);
    const players = ["Ana", "Bob"];
    expect(await finishResult(ana, { id, players, result: DRAW })).toBe("finished");
    const first = await gamesState(running);

    advanceMinutes(1);
    const second = await finishResult(bo, {
      id,
      players,
      result: { type: "won", winners: ["Bob"] },
    });

    expect(second).toBe("already-finished");
    expect(await gamesState(running)).toEqual(first);
    expect(first.results).toEqual([
      {
        gameId: id,
        outcome: "drawn",
        finishedAt: new Date(DAY_0).toISOString(),
        finishedBy: await userIdOf(running, "Ana"),
      },
    ]);
  });
});

describe("finishing a game", () => {
  it("keeps a copy of the players in the order they joined, with who won and who conceded", async () => {
    const { running, ana, bo, cy, di } = await startWithPlayers();
    const duel = await gameOf(ana, [bo]);
    const battle = await gameOf(bo, [di, ana, cy], 4);

    const answers = [
      await finishResult(ana, { id: duel, players: ["Ana", "Bob"], result: { type: "conceded" } }),
      await finishResult(cy, {
        id: battle,
        players: ["Bob", "Dan", "Ana", "Cyd"],
        result: { type: "won", winners: ["Cyd", "Bob"] },
      }),
    ];

    expect(answers).toEqual(["finished", "finished"]);
    expect(await resultPlayersOf(running, duel)).toEqual([
      { username: "Ana", won: 0, conceded: 1 },
      { username: "Bob", won: 1, conceded: 0 },
    ]);
    expect(await resultPlayersOf(running, battle)).toEqual([
      { username: "Bob", won: 1, conceded: 0 },
      { username: "Dan", won: 0, conceded: 0 },
      { username: "Ana", won: 0, conceded: 0 },
      { username: "Cyd", won: 1, conceded: 0 },
    ]);
  });

  it("[lobby.limit#finished] lets Ana, in 20 unfinished games and 3 finished ones, create one game once one of the 20 is finished", async () => {
    const { running, ana } = await startWithPlayers();
    const [first = "", ...rest] = await fillGames(running, "Ana", 23);
    for (const id of rest.slice(0, 3)) {
      await insertDraw(running.db, id, await playerIdsOf(running, id), DAY_0.toISOString());
    }
    const refusedAtTwenty = await ana.createGame({ game: "generic", seats: 2 });
    await finishResult(ana, { id: first, players: ["OtherAna", "Ana"], result: DRAW });

    const created = await ana.createGame({ game: "generic", seats: 2 });
    const refused = await ana.createGame({ game: "generic", seats: 2 });

    expect(refusedAtTwenty.status).toBe(409);
    expect(created.status).toBe(200);
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain(GAME_LIMIT_MESSAGE);
  });

  it("[lobby.my-games#finished] leaves a finished game out of My games and out of Open games", async () => {
    const { ana, bo, cy } = await startWithPlayers();
    const duel = await createdGame(ana, { game: "generic", name: "Duel", seats: 3 });
    const skirmish = await createdGame(ana, { game: "generic", name: "Skirmish", seats: 3 });
    await joinResult(bo, { id: duel });
    await joinResult(bo, { id: skirmish });

    await finishResult(bo, { id: duel, players: ["Ana", "Bob"], result: DRAW });
    const anas = await dataOf(await ana.listGames(), LobbySchema);
    const cys = await dataOf(await cy.listGames(), LobbySchema);

    expect(anas.myGames.map(({ name }) => name)).toEqual(["Skirmish"]);
    expect(anas.openGames).toEqual([]);
    expect(cys.openGames.map(({ id }) => id)).toEqual([skirmish]);
  });
});

describe("reopening a game", () => {
  it("clears the result and keeps the players", async () => {
    fakeDate();
    const { running, ana, bo } = await startWithPlayers();
    const id = await gameOf(ana, [bo]);
    await finishResult(ana, { id, players: ["Ana", "Bob"], result: DRAW });
    advanceMinutes(10);

    expect(await reopenResult(bo, id)).toBe("reopened");
    expect(await reopenResult(bo, id)).toBe("not-finished");

    const state = await gamesState(running);
    expect(state.results).toEqual([]);
    expect(state.copies).toEqual([]);
    expect(state.players.map(({ userId }) => userId).toSorted()).toEqual(
      [await userIdOf(running, "Ana"), await userIdOf(running, "Bob")].toSorted(),
    );
    expect(state.games[0]).toMatchObject({
      reopenedAt: new Date().toISOString(),
      aloneSince: null,
    });
  });

  it("starts counting again how long its one player has been alone", async () => {
    fakeDate();
    const { running, ana, bo } = await startWithPlayers();
    const id = await gameOf(ana, [bo]);
    await finishResult(ana, { id, players: ["Ana", "Bob"], result: DRAW });
    await bo.leaveGame(id);
    advanceMinutes(60);

    expect(await reopenResult(ana, id)).toBe("reopened");

    const now = new Date().toISOString();
    expect((await gamesState(running)).games[0]).toMatchObject({
      aloneSince: now,
      reopenedAt: now,
    });
  });

  it("answers too-many-games when a player is in 20 unfinished games, and then changes nothing", async () => {
    const { running, ana, bo } = await startWithPlayers();
    const id = await gameOf(ana, [bo]);
    await finishResult(ana, { id, players: ["Ana", "Bob"], result: DRAW });
    await fillGames(running, "Bob", 20);
    const before = await gamesState(running);

    expect(await reopenResult(ana, id)).toBe("too-many-games");

    expect(await gamesState(running)).toEqual(before);
  });

  it("lets a player in 19 other unfinished games reopen it", async () => {
    const { running, ana, bo } = await startWithPlayers();
    const id = await gameOf(ana, [bo]);
    await finishResult(ana, { id, players: ["Ana", "Bob"], result: DRAW });
    await fillGames(running, "Bob", 19);

    expect(await reopenResult(bo, id)).toBe("reopened");
  });
});
