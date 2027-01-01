import { encodeJson } from "@wargaming/core/codec.ts";
import { sql } from "kysely";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Browser } from "#test/support/browser.ts";
import { advanceMinutes, DAY_0, fakeDate } from "#test/support/clock.ts";
import { createdGame, dataOf, GameViewSchema, joinResult } from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

type Players = { running: TestApp; ana: Browser; bo: Browser };

async function startWithPlayers(): Promise<Players> {
  const running = await startTestApp();
  app = running;
  return {
    running,
    ana: await playerBrowser(running, "ana@example.com", "Ana"),
    bo: await playerBrowser(running, "bo@example.com", "Bob"),
  };
}

type Games = { duel: string; skirmish: string };

/** `Ana` alone in "Duel", and in "Skirmish", which `Bob` joined. */
async function anaInTwoGames({ ana, bo }: Players): Promise<Games> {
  const duel = await createdGame(ana, { game: "generic", name: "Duel", seats: 2 });
  const skirmish = await createdGame(ana, { game: "generic", name: "Skirmish", seats: 2 });
  expect(await joinResult(bo, { id: skirmish })).toBe("joined");
  return { duel, skirmish };
}

async function userIdOf(browser: Browser): Promise<string> {
  const user = await browser.user();
  if (user === null) {
    throw new Error("Not signed in");
  }
  return user.id;
}

/** Every row of the games' tables, as text. */
async function gameRows(running: TestApp): Promise<string> {
  const games = await running.db.selectFrom("games").selectAll().execute();
  const players = await running.db.selectFrom("gamePlayers").selectAll().execute();
  return encodeJson(z.unknown(), [games, players]);
}

async function gameIds(running: TestApp): Promise<string[]> {
  const rows = await running.db.selectFrom("games").select("id").orderBy("id").execute();
  return rows.map(({ id }) => id);
}

describe("deleting an account with games", () => {
  it("[lobby.delete-account#leaves] deletes Duel, leaves Bob alone in Skirmish, and no games' row holds Ana's ID", async () => {
    const players = await startWithPlayers();
    const { running, ana, bo } = players;
    const { duel, skirmish } = await anaInTwoGames(players);
    const anaId = await userIdOf(ana);
    expect(await gameRows(running)).toContain(anaId);

    expect((await ana.deleteAccount("Ana")).status).toBe(200);

    expect(await gameIds(running)).toEqual([skirmish]);
    expect(await gameIds(running)).not.toContain(duel);
    const view = await dataOf(await bo.showGame(skirmish), GameViewSchema);
    expect(view?.players).toEqual(["Bob"]);
    expect(await gameRows(running)).not.toContain(anaId);
  });

  it("starts counting how long Bob is alone from the time of the deletion", async () => {
    fakeDate();
    const players = await startWithPlayers();
    const { skirmish } = await anaInTwoGames(players);
    advanceMinutes(10);

    await players.ana.deleteAccount("Ana");

    const game = await players.running.db
      .selectFrom("games")
      .select("aloneSince")
      .where("id", "=", skirmish)
      .executeTakeFirstOrThrow();
    expect(game.aloneSince).toBe(new Date(DAY_0.getTime() + 10 * 60 * 1000).toISOString());
  });

  it("with a wrong username, keeps the account and every game as it was", async () => {
    const players = await startWithPlayers();
    await anaInTwoGames(players);
    const before = await gameRows(players.running);

    expect((await players.ana.deleteAccount("Bob")).status).toBe(400);

    expect(await gameRows(players.running)).toBe(before);
    expect(await players.ana.user()).toMatchObject({ username: "Ana" });
  });

  it("when deleting the user fails, keeps the account and every game as it was", async () => {
    const players = await startWithPlayers();
    const { running, ana } = players;
    await anaInTwoGames(players);
    const before = await gameRows(running);
    await sql`
      CREATE TRIGGER refuse_user_delete BEFORE DELETE ON users
      BEGIN SELECT RAISE(ABORT, 'refused'); END
    `.execute(running.db);

    expect((await ana.deleteAccount("Ana")).status).toBe(500);

    expect(await gameRows(running)).toBe(before);
    expect(await ana.user()).toMatchObject({ username: "Ana" });
  });
});
