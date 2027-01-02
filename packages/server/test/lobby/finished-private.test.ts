import { afterEach, describe, expect, it, vi } from "vitest";
import { joinGame } from "#/lobby/lobby.ts";
import type { Browser } from "#test/support/browser.ts";
import { DAY_0, fakeDate } from "#test/support/clock.ts";
import {
  AnyGameViewSchema,
  createdGame,
  dataOf,
  insertGame,
  insertUser,
  inviteOf,
  joinResult,
  LobbySchema,
} from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

const GAME_PASSWORD = "swordfish";
const FINISHED_TO_VISITOR = { role: "visitor", finished: true };

let app: TestApp | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

type Players = { running: TestApp; ana: Browser; bo: Browser; cy: Browser };

async function startWithPlayers(passwordGuesses = false): Promise<Players> {
  const running = await startTestApp({ passwordGuesses });
  app = running;
  return {
    running,
    ana: await playerBrowser(running, "ana@example.com", "Ana"),
    bo: await playerBrowser(running, "bo@example.com", "Bob"),
    cy: await playerBrowser(running, "cy@example.com", "Cyd"),
  };
}

/** "Skirmish", a Generic game for 3 of Ana and then Bo. */
async function skirmish(ana: Browser, bo: Browser, password?: string): Promise<string> {
  const id = await createdGame(ana, { game: "generic", name: "Skirmish", seats: 3, password });
  expect(await joinResult(bo, { id, password })).toBe("joined");
  return id;
}

async function finishWithDraw(ana: Browser, id: string): Promise<void> {
  const response = await ana.finishGame({ id, players: ["Ana", "Bob"], result: { type: "drawn" } });
  expect(await response.text()).toContain("finished");
}

async function wrongGuesses(browser: Browser, id: string, count: number): Promise<string[]> {
  const results: string[] = [];
  for (let guess = 0; guess < count; guess += 1) {
    results.push(await joinResult(browser, { id, password: `wrong-${guess}` }));
  }
  return results;
}

async function playersOf(running: TestApp, id: string): Promise<string[]> {
  const rows = await running.db
    .selectFrom("gamePlayers")
    .innerJoin("users", "users.id", "gamePlayers.userId")
    .select("users.username")
    .where("gameId", "=", id)
    .execute();
  return rows.map(({ username }) => username ?? "").sort();
}

describe("a finished game to someone who isn't in it", () => {
  it("[result.private#visitor] is sent only that it is finished, with or without its invite, and nothing else holds its name, players or result", async () => {
    const { ana, bo, cy } = await startWithPlayers();
    const id = await skirmish(ana, bo);
    const invite = await inviteOf(ana, id);
    await finishWithDraw(ana, id);

    const answers = [
      await (await cy.listGames()).text(),
      await (await cy.showGame(id)).text(),
      await (await cy.showGame(id, invite)).text(),
    ];

    expect(await dataOf(await cy.listGames(), LobbySchema)).toEqual({ myGames: [], openGames: [] });
    expect(await dataOf(await cy.showGame(id), AnyGameViewSchema)).toEqual(FINISHED_TO_VISITOR);
    expect(await dataOf(await cy.showGame(id, invite), AnyGameViewSchema)).toEqual(
      FINISHED_TO_VISITOR,
    );
    for (const text of ["Skirmish", "Ana", "Bob", "drawn", "generic"]) {
      expect(answers.join("\n")).not.toContain(text);
    }
  });

  it("[result.private#visitor] lets nobody join it, even through its invite", async () => {
    const { running, ana, bo, cy } = await startWithPlayers();
    const id = await skirmish(ana, bo);
    const invite = await inviteOf(ana, id);
    await finishWithDraw(ana, id);

    expect(await joinResult(cy, { id })).toBe("finished");
    expect(await joinResult(cy, { id, invite })).toBe("finished");

    expect(await playersOf(running, id)).toEqual(["Ana", "Bob"]);
  });

  it("[result.private#join] answers finished to a Join sent right after the game was finished", async () => {
    const { running, ana, bo, cy } = await startWithPlayers();
    const id = await skirmish(ana, bo);
    expect(await dataOf(await cy.showGame(id), AnyGameViewSchema)).toMatchObject({
      players: ["Ana", "Bob"],
    });

    await finishWithDraw(ana, id);
    const result = await joinResult(cy, { id });

    expect(result).toBe("finished");
    expect(await playersOf(running, id)).toEqual(["Ana", "Bob"]);
    expect(await dataOf(await cy.showGame(id), AnyGameViewSchema)).toEqual(FINISHED_TO_VISITOR);
  });

  it("[result.private#join] answers finished when the game was finished between the checks and the transaction", async () => {
    const { running, ana, bo } = await startWithPlayers();
    const id = await skirmish(ana, bo);
    const cyId = await insertUser(running.db, "Cyd2");
    await finishWithDraw(ana, id);

    expect(await joinGame(running.db, cyId, id)).toBe("finished");

    expect(await playersOf(running, id)).toEqual(["Ana", "Bob"]);
  });

  it("[result.private] takes no guess at a finished game's password", async () => {
    fakeDate();
    const { ana, bo, cy } = await startWithPlayers(true);
    const id = await skirmish(ana, bo, GAME_PASSWORD);
    await finishWithDraw(ana, id);

    const whileFinished = await wrongGuesses(cy, id, 6);
    expect(await (await ana.reopenGame(id)).text()).toContain("reopened");
    const reopened = await wrongGuesses(cy, id, 6);

    expect(whileFinished).toEqual(Array(6).fill("finished"));
    expect(reopened).toEqual([...Array(5).fill("wrong-password"), "too-many-attempts"]);
  });

  it("[result.private] answers finished, not the limit, to a player in 20 games", async () => {
    const { running, ana, bo, cy } = await startWithPlayers();
    const id = await skirmish(ana, bo);
    await finishWithDraw(ana, id);
    await fillGames(running, "Cyd", 20);

    expect(await joinResult(cy, { id })).toBe("finished");
  });

  it("[lobby.game-page#missing] still answers null for a game that doesn't exist", async () => {
    const { cy } = await startWithPlayers();

    expect(await dataOf(await cy.showGame("nope"), AnyGameViewSchema)).toBeNull();
    expect(await joinResult(cy, { id: "nope" })).toBe("not-found");
  });
});

/** Puts `username` in `count` unfinished games of someone else's, written straight into the database. */
async function fillGames(running: TestApp, username: string, count: number): Promise<void> {
  const user = await running.db
    .selectFrom("users")
    .select("id")
    .where("username", "=", username)
    .executeTakeFirstOrThrow();
  const other = await insertUser(running.db, "Filler");
  for (let index = 0; index < count; index += 1) {
    await insertGame(
      running.db,
      { id: `filler-${index}`, seats: 3, createdAt: DAY_0.toISOString() },
      [other, user.id],
    );
  }
}
