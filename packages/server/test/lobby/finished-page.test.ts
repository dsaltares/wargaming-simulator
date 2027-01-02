import { encodeJson } from "@wargaming/core/codec.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Browser } from "#test/support/browser.ts";
import { DAY_0, fakeDate, goToDay } from "#test/support/clock.ts";
import {
  firstStandOf,
  follow,
  pageHeaders,
  type TableClient,
  tableClient,
  tableOf,
  wholeGameOf,
} from "#test/support/live.ts";
import {
  AnyGameViewSchema,
  createdGame,
  dataOf,
  insertGame,
  insertUser,
  joinResult,
  LobbySchema,
  PastGamesSchema,
} from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { everyRow } from "#test/support/rows.ts";
import { moveStand, undo } from "#test/support/tables.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;
const clients: TableClient[] = [];

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await app?.close();
  app = undefined;
});

type Players = { running: TestApp; ana: Browser; bo: Browser; cy: Browser };

async function startWithPlayers(): Promise<Players> {
  const running = await startTestApp();
  app = running;
  return {
    running,
    ana: await playerBrowser(running, "ana@example.com", "Ana"),
    bo: await playerBrowser(running, "bo@example.com", "Bob"),
    cy: await playerBrowser(running, "cy@example.com", "Cyd"),
  };
}

function clientOf(running: TestApp, browser: Browser): TableClient {
  const client = tableClient(running, pageHeaders(running, browser));
  clients.push(client);
  return client;
}

const FinishedSchema = z.strictObject({ result: z.string() });

async function finish(browser: Browser, id: string, result: Record<string, unknown>) {
  const players = ["Ana", "Bob"];
  return (await dataOf(await browser.finishGame({ id, players, result }), FinishedSchema)).result;
}

async function reopen(browser: Browser, id: string) {
  return (await dataOf(await browser.reopenGame(id), FinishedSchema)).result;
}

const bobWon = { type: "won", winners: ["Bob"] };

/** A game of `Ana` and then `Bob`. */
async function duel({ ana, bo }: Players, input: Record<string, unknown> = {}): Promise<string> {
  const id = await createdGame(ana, { game: "generic", seats: 2, ...input });
  expect(await joinResult(bo, { id })).toBe("joined");
  return id;
}

async function pageOf(browser: Browser, id: string) {
  return dataOf(await browser.showGame(id), AnyGameViewSchema);
}

async function pastIds(browser: Browser): Promise<string[]> {
  return (await dataOf(await browser.pastGames(), PastGamesSchema)).games.map(({ id }) => id);
}

const ANA_LOST = { username: "Ana", won: false, conceded: false };
const BOB_WON = { username: "Bob", won: true, conceded: false };

describe("a finished game's page to its players", () => {
  it("[result.page#player] sends Bob its name, pack, result, who finished it and when, and its players", async () => {
    fakeDate();
    const players = await startWithPlayers();
    const id = await duel(players, { game: "triumph", name: "Friday battle" });
    goToDay(1);
    expect(await finish(players.ana, id, bobWon)).toBe("finished");

    expect(await pageOf(players.bo, id)).toEqual({
      role: "player",
      id,
      game: "triumph",
      name: "Friday battle",
      result: {
        outcome: "won",
        players: [ANA_LOST, BOB_WON],
        finishedBy: "Ana",
        finishedAt: new Date(DAY_0.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      },
      keptByOthers: true,
    });
  });

  it("[result.page#free-seat] sends neither its seats nor its invite, though a seat was never taken", async () => {
    const players = await startWithPlayers();
    const id = await duel(players, { seats: 4 });
    await players.ana.finishGame({ id, players: ["Ana", "Bob"], result: { type: "drawn" } });

    const page = await pageOf(players.ana, id);

    expect(page).not.toHaveProperty("seats");
    expect(page).not.toHaveProperty("inviteToken");
    expect(page).toMatchObject({ result: { outcome: "drawn" } });
  });

  it("[result.text#renamed] names Bob by their new username", async () => {
    const players = await startWithPlayers();
    const id = await duel(players);
    await finish(players.ana, id, bobWon);

    expect((await players.bo.setUsername("Bobby")).status).toBe(200);

    expect(await pageOf(players.ana, id)).toMatchObject({
      result: { players: [ANA_LOST, { ...BOB_WON, username: "Bobby" }] },
    });
  });
});

describe("removing a past game", () => {
  it("[result.remove#one] leaves Bob's past games, reads finished to Bob, and Ana keeps it with both players", async () => {
    const players = await startWithPlayers();
    const { ana, bo } = players;
    const id = await duel(players);
    await finish(ana, id, bobWon);

    await bo.leaveGame(id);

    expect(await pastIds(bo)).toEqual([]);
    expect(await pageOf(bo, id)).toEqual({ role: "visitor", finished: true });
    expect(await pastIds(ana)).toEqual([id]);
    expect(await pageOf(ana, id)).toMatchObject({
      result: { players: [ANA_LOST, BOB_WON] },
      keptByOthers: false,
    });
  });

  it("[result.remove#last] deletes the game, its table, its log and its result once Ana removes it too", async () => {
    const players = await startWithPlayers();
    const { running, ana, bo } = players;
    const id = await duel(players);
    const client = clientOf(running, ana);
    const table = follow(client, id);
    await client.send(id, [moveStand(firstStandOf(await wholeGameOf(table)), 100)]);
    table.stop();
    await finish(ana, id, bobWon);
    await bo.leaveGame(id);
    expect(await everyRow(running)).toContain(id);

    await ana.leaveGame(id);

    expect(await pageOf(ana, id)).toBeNull();
    expect(await everyRow(running)).not.toContain(id);
  });

  it("[result.remove] ends the table Bob has open in another tab, to go to the game's page", async () => {
    const players = await startWithPlayers();
    const { running, ana, bo } = players;
    const id = await duel(players);
    await finish(ana, id, bobWon);
    const table = follow(clientOf(running, bo), id);
    await wholeGameOf(table);

    await bo.leaveGame(id);

    const ErrorCodeSchema = z.object({ data: z.object({ code: z.string() }) });
    expect(ErrorCodeSchema.parse(await table.error).data.code).toBe("FORBIDDEN");
  });
});

async function userIdOf(browser: Browser): Promise<string> {
  const user = await browser.user();
  if (user === null) {
    throw new Error("Not signed in");
  }
  return user.id;
}

/** Every row of the tables about games, as text. */
async function gameRows(running: TestApp): Promise<string> {
  const { db } = running;
  return encodeJson(z.unknown(), [
    await db.selectFrom("games").selectAll().execute(),
    await db.selectFrom("gamePlayers").selectAll().execute(),
    await db.selectFrom("gameResults").selectAll().execute(),
    await db.selectFrom("gameResultPlayers").selectAll().execute(),
    await db.selectFrom("gameSteps").selectAll().execute(),
  ]);
}

describe("a player who deleted their account", () => {
  it("[result.deleted-player#shown] reads as a deleted player on the page and in the past games, and no games' row holds Ana", async () => {
    const players = await startWithPlayers();
    const { running, ana, bo } = players;
    const id = await duel(players, { name: "Duel" });
    await finish(ana, id, { type: "won", winners: ["Ana"] });
    const anaId = await userIdOf(ana);
    expect(await gameRows(running)).toContain(anaId);

    expect((await ana.deleteAccount("Ana")).status).toBe(200);

    const deletedWinner = { username: null, won: true, conceded: false };
    const bobLost = { username: "Bob", won: false, conceded: false };
    expect(await pageOf(bo, id)).toMatchObject({
      result: { players: [deletedWinner, bobLost], finishedBy: null },
      keptByOthers: false,
    });
    const past = await dataOf(await bo.pastGames(), PastGamesSchema);
    expect(past.games[0]?.result).toMatchObject({
      players: [deletedWinner, bobLost],
      finishedBy: null,
    });
    expect(await gameRows(running)).not.toContain(anaId);
    expect(await gameRows(running)).not.toContain("Ana");
  });
});

/** Puts `username` in 20 unfinished games of someone else's, written straight into the database. */
async function fillGames(running: TestApp, browser: Browser): Promise<void> {
  const userId = await userIdOf(browser);
  const other = await insertUser(running.db, "Filler");
  for (let index = 0; index < 20; index += 1) {
    const game = { id: `filler-${index}`, seats: 3, createdAt: DAY_0.toISOString() };
    await insertGame(running.db, game, [other, userId]);
  }
}

describe("reopening a game from its page", () => {
  it("[result.reopen#wrong] puts it back in both players' games with the same undo and redo, and Bob finishes it again", async () => {
    const players = await startWithPlayers();
    const { running, ana, bo } = players;
    const id = await duel(players);
    const client = clientOf(running, ana);
    const standId = firstStandOf(await wholeGameOf(follow(client, id)));
    const second = moveStand(standId, 200);
    const answers = await client.send(id, [moveStand(standId, 100), second, undo(second.id)]);
    expect(answers.map((answer) => answer.type)).toEqual(["accepted", "accepted", "accepted"]);
    await finish(ana, id, { type: "won", winners: ["Ana"] });

    expect(await reopen(bo, id)).toBe("reopened");
    const myGames = async (browser: Browser) =>
      (await dataOf(await browser.listGames(), LobbySchema)).myGames.map((game) => game.id);
    const table = follow(clientOf(running, bo), id);
    await wholeGameOf(table);
    const history = tableOf(table);
    expect(await myGames(ana)).toEqual([id]);
    expect(await myGames(bo)).toEqual([id]);
    expect({ undo: history.step, redo: history.entries.length - history.step }).toEqual({
      undo: 1,
      redo: 1,
    });
    expect(await finish(bo, id, bobWon)).toBe("finished");

    expect(await pageOf(ana, id)).toMatchObject({
      result: { outcome: "won", players: [ANA_LOST, BOB_WON], finishedBy: "Bob" },
    });
  });

  it("[result.reopen#removed] frees the seat of Bob, who removed it, and lists it under Cyd's open games", async () => {
    const players = await startWithPlayers();
    const { ana, bo, cy } = players;
    const id = await duel(players, { game: "triumph" });
    await finish(ana, id, bobWon);
    await bo.leaveGame(id);

    expect(await reopen(ana, id)).toBe("reopened");

    expect(await pageOf(ana, id)).toMatchObject({ role: "player", players: ["Ana"], seats: 2 });
    const open = (await dataOf(await cy.listGames(), LobbySchema)).openGames;
    expect(open.map((game) => game.id)).toEqual([id]);
  });

  it("[result.reopen#limit] keeps it finished when Bob is in 20 unfinished games", async () => {
    const players = await startWithPlayers();
    const { running, ana, bo } = players;
    const id = await duel(players);
    await finish(ana, id, bobWon);
    await fillGames(running, bo);

    expect(await reopen(ana, id)).toBe("too-many-games");

    expect(await pageOf(ana, id)).toMatchObject({ result: { outcome: "won" } });
  });
});
