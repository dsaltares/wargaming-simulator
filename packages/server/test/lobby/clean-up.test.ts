import { sql } from "kysely";
import cron from "node-cron";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CleanUp, startCleanUp } from "#/lobby/clean-up.ts";
import { leaveGame } from "#/lobby/lobby.ts";
import { reopenGame } from "#/lobby/results.ts";
import type { Browser } from "#test/support/browser.ts";
import {
  DAY_0,
  fakeDate,
  fakeDateAndTimers,
  fakeOnlyDate,
  goToDay,
  passUntil,
} from "#test/support/clock.ts";
import {
  createdGame,
  dataOf,
  GameViewSchema,
  gameCount,
  insertDraw,
  insertGame,
  insertUser,
  LobbySchema,
} from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { firstStandId, follower, moveStand } from "#test/support/tables.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;
let cleanUp: CleanUp | undefined;

afterEach(async () => {
  cleanUp?.stop();
  cleanUp = undefined;
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

async function startApp(): Promise<TestApp> {
  app = await startTestApp();
  return app;
}

/** Starts the clean-up with the timers faked from `now`, and returns the lines it logs. */
function startCleanUpAt(running: TestApp, now: string, db = running.db): string[] {
  const errors: string[] = [];
  fakeDateAndTimers(now);
  cleanUp = startCleanUp({
    db,
    liveGames: running.liveGames,
    logError: (message) => errors.push(message),
  });
  return errors;
}

async function userIdOf(running: TestApp, username: string): Promise<string> {
  const user = await running.db
    .selectFrom("users")
    .select("id")
    .where("username", "=", username)
    .executeTakeFirstOrThrow();
  return user.id;
}

/** The rows of the game's table and log left in the database. */
async function tableRows(running: TestApp, gameId: string) {
  const tables = await running.db
    .selectFrom("gameTables")
    .select("gameId")
    .where("gameId", "=", gameId)
    .execute();
  const steps = await running.db
    .selectFrom("gameSteps")
    .select("seq")
    .where("gameId", "=", gameId)
    .execute();
  return { tables: tables.length, steps: steps.length };
}

async function gameOf(browser: Browser, id: string) {
  fakeOnlyDate();
  return dataOf(await browser.showGame(id), GameViewSchema);
}

describe("clean-up", () => {
  it("[lobby.clean-up#alone] keeps a game alone since 10:30 at 10:00 seven days later, and deletes it at 11:00", async () => {
    const running = await startApp();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T10:30:00Z") });
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const id = await createdGame(ana, { game: "generic", seats: 2 });
    startCleanUpAt(running, "2027-01-01T10:30:00Z");

    await passUntil("2027-01-08T10:59:59Z");
    expect(await gameCount(running.db)).toBe(1);

    await passUntil("2027-01-08T11:00:00Z");
    expect(await gameCount(running.db)).toBe(0);
    expect(await gameOf(ana, id)).toBeNull();
  });

  it("[lobby.clean-up#left] counts the seven days from when the other player left", async () => {
    const running = await startApp();
    fakeDate();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await playerBrowser(running, "bo@example.com", "Bob");
    const id = await createdGame(ana, { game: "generic", seats: 2 });
    goToDay(1);
    await bo.joinGame({ id });
    vi.setSystemTime(new Date("2027-01-10T10:30:00Z"));
    await bo.leaveGame(id);
    startCleanUpAt(running, "2027-01-10T10:30:00Z");

    await passUntil("2027-01-17T10:45:00Z");
    expect(await gameCount(running.db)).toBe(1);

    await passUntil("2027-01-17T11:15:00Z");
    expect(await gameCount(running.db)).toBe(0);
  });

  it("[lobby.clean-up#together] keeps a game in which two players have been for 30 days", async () => {
    const running = await startApp();
    const ana = await insertUser(running.db, "Ana");
    const bo = await insertUser(running.db, "Bob");
    const since = DAY_0.toISOString();
    await insertGame(running.db, { id: "together", seats: 4, createdAt: since }, [ana, bo]);
    await insertGame(running.db, { id: "alone", createdAt: since, aloneSince: since }, [ana]);
    startCleanUpAt(running, "2027-01-31T10:30:00Z");

    await passUntil("2027-01-31T11:00:00Z");

    const ids = await running.db.selectFrom("games").select("id").execute();
    expect(ids).toEqual([{ id: "together" }]);
  });

  it("[lobby.clean-up#played] keeps a game with a step on its table for 90 days, then deletes it, its table and its log", async () => {
    const running = await startApp();
    fakeDate();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await playerBrowser(running, "bo@example.com", "Bob");
    const id = await createdGame(ana, { game: "generic", seats: 2 });
    await bo.joinGame({ id });
    const table = await follower(running.liveGames, id, await userIdOf(running, "Ana"));
    const sent = await running.liveGames.send(
      id,
      table.userId,
      moveStand(firstStandId(table.history), 5),
    );
    expect(sent).toEqual({ type: "accepted", seq: 1 });
    table.stop();
    vi.setSystemTime(new Date("2027-01-10T10:30:00Z"));
    await bo.leaveGame(id);
    startCleanUpAt(running, "2027-01-10T10:30:00Z");

    await passUntil("2027-04-10T10:15:00Z");
    expect(await gameCount(running.db)).toBe(1);
    expect(await tableRows(running, id)).toEqual({ tables: 1, steps: 1 });

    await passUntil("2027-04-10T11:15:00Z");
    expect(await gameCount(running.db)).toBe(0);
    expect(await tableRows(running, id)).toEqual({ tables: 0, steps: 0 });
    // Two sign-ups hash passwords, which takes over 5 s on a loaded machine.
  }, 15_000);

  it("[lobby.clean-up#reopened] keeps a finished game alone for months, and counts 90 days from its reopening", async () => {
    const running = await startApp();
    const ana = await insertUser(running.db, "Ana");
    const bo = await insertUser(running.db, "Bob");
    const since = "2026-12-01T10:00:00.000Z";
    await insertGame(running.db, { id: "reopened", createdAt: since }, [ana, bo]);
    const table = await follower(running.liveGames, "reopened", ana);
    await running.liveGames.send("reopened", ana, moveStand(firstStandId(table.history), 5));
    table.stop();
    await insertDraw(running.db, "reopened", [ana, bo], "2026-12-02T10:00:00.000Z");
    startCleanUpAt(running, "2027-01-01T10:30:00Z");
    await leaveGame(running.db, bo, "reopened");

    await passUntil("2027-05-01T10:30:00Z");
    expect(await gameCount(running.db)).toBe(1);
    expect(await reopenGame(running.db, ana, "reopened")).toBe("reopened");

    await passUntil("2027-07-30T10:15:00Z");
    expect(await gameCount(running.db)).toBe(1);

    await passUntil("2027-07-30T11:15:00Z");
    expect(await gameCount(running.db)).toBe(0);
    expect(await tableRows(running, "reopened")).toEqual({ tables: 0, steps: 0 });
  }, 15_000);

  it("[lobby.clean-up#alone] deletes after 7 days a game whose table was opened but never changed, and closes it", async () => {
    const running = await startApp();
    const ana = await insertUser(running.db, "Ana");
    const since = DAY_0.toISOString();
    await insertGame(running.db, { id: "opened", createdAt: since, aloneSince: since }, [ana]);
    const table = await follower(running.liveGames, "opened", ana);
    startCleanUpAt(running, "2027-01-08T10:30:00Z");

    await passUntil("2027-01-08T11:00:00Z");

    expect(await gameCount(running.db)).toBe(0);
    expect(await tableRows(running, "opened")).toEqual({ tables: 0, steps: 0 });
    expect(table.closed).toEqual(["left"]);
    expect(running.liveGames.isLoaded("opened")).toBe(false);
    const sent = await running.liveGames.send(
      "opened",
      ana,
      moveStand(firstStandId(table.history), 5),
    );
    expect(sent).toEqual({ type: "refused", refusal: "no-access" });
    expect(await tableRows(running, "opened")).toEqual({ tables: 0, steps: 0 });
  });

  it("tells the live tables of each game it deletes, so that they close", async () => {
    const running = await startApp();
    const ana = await insertUser(running.db, "Ana");
    const since = DAY_0.toISOString();
    await insertGame(running.db, { id: "alone", createdAt: since, aloneSince: since }, [ana]);
    const told: string[] = [];
    fakeDateAndTimers("2027-01-31T10:30:00Z");
    cleanUp = startCleanUp({
      db: running.db,
      liveGames: {
        playersChanged: async (gameId) => void told.push(gameId),
        changeResult: (_gameId, run) => run(),
      },
      logError: () => {},
    });

    await passUntil("2027-01-31T11:00:00Z");

    expect(told).toEqual(["alone"]);
  });

  it("[lobby.clean-up#failure] logs a refused clean-up, keeps answering, and deletes the game at the next one", async () => {
    const running = await startApp();
    fakeDate();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    await createdGame(ana, { game: "generic", seats: 2, name: "Duel" });
    await sql`create trigger refuse before delete on games begin select raise(abort, 'refused'); end`.execute(
      running.db,
    );
    const errors = startCleanUpAt(running, "2027-01-09T10:30:00Z");

    await passUntil("2027-01-09T11:00:00Z");
    expect(await gameCount(running.db)).toBe(1);
    expect(errors).toEqual(["The clean-up of lonely games failed: refused"]);

    await sql`drop trigger refuse`.execute(running.db);
    await passUntil("2027-01-09T12:00:00Z");
    expect(await gameCount(running.db)).toBe(0);
    expect(errors).toHaveLength(1);

    fakeOnlyDate();
    const lobby = await dataOf(await ana.listGames(), LobbySchema);
    expect(lobby.myGames).toEqual([]);
  });

  it("runs on the hour in UTC, and nothing is left scheduled once stopped", async () => {
    const running = await startApp();
    const runs: string[] = [];
    const timed = running.db.withPlugin({
      transformQuery: ({ node }) => {
        runs.push(new Date().toISOString());
        return node;
      },
      transformResult: async ({ result }) => result,
    });
    const errors = startCleanUpAt(running, "2027-01-01T10:30:00Z", timed);
    expect(cron.getTasks().size).toBe(1);

    await passUntil("2027-01-01T13:30:00Z");
    expect([...new Set(runs)]).toEqual([
      "2027-01-01T11:00:00.000Z",
      "2027-01-01T12:00:00.000Z",
      "2027-01-01T13:00:00.000Z",
    ]);
    expect(errors).toEqual([]);

    cleanUp?.stop();
    cleanUp = undefined;
    expect(cron.getTasks().size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
