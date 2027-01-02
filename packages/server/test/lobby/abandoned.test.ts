import { CompiledQuery, sql } from "kysely";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CleanUp, type CleanUpOptions, startCleanUp } from "#/lobby/clean-up.ts";
import { dueToAbandon, listPastGames } from "#/lobby/results.ts";
import type { Browser } from "#test/support/browser.ts";
import { fakeDate, fakeDateAndTimers, fakeOnlyDate, passUntil } from "#test/support/clock.ts";
import {
  createdGame,
  dataOf,
  insertDraw,
  insertGame,
  insertUser,
  LobbySchema,
  PastGamesSchema,
} from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { firstStandId, follower, moveStand, undo } from "#test/support/tables.ts";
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
function startCleanUpAt(
  running: TestApp,
  now: string,
  liveGames: CleanUpOptions["liveGames"] = running.liveGames,
): string[] {
  const errors: string[] = [];
  fakeDateAndTimers(now);
  cleanUp = startCleanUp({ db: running.db, liveGames, logError: (line) => errors.push(line) });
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

async function outcomeOf(running: TestApp, gameId: string): Promise<string | null> {
  const row = await running.db
    .selectFrom("gameResults")
    .select("outcome")
    .where("gameId", "=", gameId)
    .executeTakeFirst();
  return row?.outcome ?? null;
}

/** A step of the game's log, written straight into the database. */
async function insertStep(running: TestApp, gameId: string, seq: number, acceptedAt: string) {
  await running.db
    .insertInto("gameSteps")
    .values({
      gameId,
      seq,
      changeId: `change-${seq}`,
      change: "{}",
      userId: null,
      acceptedAt,
      hash: "",
    })
    .execute();
}

type Players = { ana: string; bo: string };

async function insertPlayers(running: TestApp): Promise<Players> {
  return { ana: await insertUser(running.db, "Ana"), bo: await insertUser(running.db, "Bob") };
}

/** A game of Ana and Bob created on 1 January 2027, with a step on each of `stepsAt`. */
async function insertGameOfTwo(
  running: TestApp,
  { ana, bo }: Players,
  id: string,
  stepsAt: string[] = [],
): Promise<void> {
  await insertGame(running.db, { id, name: "Duel", createdAt: "2027-01-01T00:00:00.000Z" }, [
    ana,
    bo,
  ]);
  for (const [index, acceptedAt] of stepsAt.entries()) {
    await insertStep(running, id, index + 1, acceptedAt);
  }
}

async function pastOf(browser: Browser) {
  fakeOnlyDate();
  const page = await dataOf(await browser.pastGames(), PastGamesSchema);
  return page.games.map(({ id, result }) => ({ id, result }));
}

const ABANDONED_BY_ANA_AND_BOB = {
  outcome: "abandoned",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bob", won: false, conceded: false },
  ],
  finishedBy: null,
};

describe("abandoned games", () => {
  it("[result.abandoned#steps] abandons a game at 11:00 ninety days after its last step at 10:30, an undo included", async () => {
    const running = await startApp();
    fakeDate();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await playerBrowser(running, "bo@example.com", "Bob");
    const id = await createdGame(ana, { game: "generic", seats: 2 });
    await bo.joinGame({ id });
    const table = await follower(running.liveGames, id, await userIdOf(running, "Ana"));
    const move = moveStand(firstStandId(table.history), 5);
    await running.liveGames.send(id, table.userId, move);
    vi.setSystemTime(new Date("2027-01-10T10:30:00Z"));
    expect(await running.liveGames.send(id, table.userId, undo(move.id))).toEqual({
      type: "accepted",
      seq: 2,
    });
    table.stop();
    startCleanUpAt(running, "2027-01-10T10:30:00Z");

    await passUntil("2027-04-10T10:15:00Z");
    expect(await outcomeOf(running, id)).toBeNull();

    await passUntil("2027-04-10T11:15:00Z");
    const abandoned = {
      id,
      result: { ...ABANDONED_BY_ANA_AND_BOB, finishedAt: "2027-04-10T11:00:00.000Z" },
    };
    expect(await pastOf(ana)).toEqual([abandoned]);
    expect(await pastOf(bo)).toEqual([abandoned]);
    // Two sign-ups hash passwords, which takes over 5 s on a loaded machine.
  }, 15_000);

  it("[result.abandoned#steps] counts from the step with the highest seq, and keeps games of 30 and 89 days", async () => {
    const running = await startApp();
    const players = await insertPlayers(running);
    await insertGameOfTwo(running, players, "due", [
      "2027-01-01T10:00:00Z",
      "2027-01-01T10:30:00Z",
    ]);
    await insertGameOfTwo(running, players, "89-days", [
      "2027-01-01T10:00:00Z",
      "2027-01-02T10:30:00Z",
    ]);
    await insertGameOfTwo(running, players, "30-days", ["2027-03-01T10:30:00Z"]);
    startCleanUpAt(running, "2027-04-01T10:30:00Z");

    await passUntil("2027-04-01T11:00:00Z");

    expect(await outcomeOf(running, "due")).toBe("abandoned");
    expect(await outcomeOf(running, "89-days")).toBeNull();
    expect(await outcomeOf(running, "30-days")).toBeNull();
  });

  it("[result.abandoned#reopened] counts the ninety days from when the game was reopened", async () => {
    const running = await startApp();
    fakeDate();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await playerBrowser(running, "bo@example.com", "Bob");
    const id = await createdGame(ana, { game: "generic", seats: 2 });
    await bo.joinGame({ id });
    await insertStep(running, id, 1, "2027-01-10T10:30:00.000Z");
    await ana.finishGame({ id, players: ["Ana", "Bob"], result: { type: "drawn" } });
    vi.setSystemTime(new Date("2027-05-01T10:30:00Z"));
    expect((await ana.reopenGame(id)).status).toBe(200);
    expect(await outcomeOf(running, id)).toBeNull();
    startCleanUpAt(running, "2027-05-01T10:30:00Z");

    await passUntil("2027-07-30T10:15:00Z");
    expect(await outcomeOf(running, id)).toBeNull();

    await passUntil("2027-07-30T11:15:00Z");
    expect(await outcomeOf(running, id)).toBe("abandoned");
  }, 15_000);

  it("[result.abandoned#never-played] counts the ninety days from when the last player joined", async () => {
    const running = await startApp();
    const ana = await insertUser(running.db, "Ana");
    const bo = await insertUser(running.db, "Bob");
    await insertGame(running.db, { id: "joined", createdAt: "2027-01-01T09:00:00.000Z" }, [ana]);
    await running.db
      .insertInto("gamePlayers")
      .values({ gameId: "joined", userId: bo, joinedAt: "2027-01-05T10:30:00.000Z" })
      .execute();
    startCleanUpAt(running, "2027-01-05T10:30:00Z");

    await passUntil("2027-04-05T10:15:00Z");
    expect(await outcomeOf(running, "joined")).toBeNull();

    await passUntil("2027-04-05T11:15:00Z");
    expect(await outcomeOf(running, "joined")).toBe("abandoned");
    expect(await listPastGames(running.db, bo, null)).toMatchObject({
      games: [{ id: "joined", result: ABANDONED_BY_ANA_AND_BOB }],
    });
    // Ninety days of hourly clean-ups take over 5 s on a loaded machine.
  }, 15_000);

  it("[result.abandoned#failure] logs a refused write, keeps answering, and abandons the game at the next hour", async () => {
    const running = await startApp();
    fakeDate();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await insertUser(running.db, "Bob");
    const anaId = await userIdOf(running, "Ana");
    await insertGame(
      running.db,
      { id: "due", name: "Duel", createdAt: "2026-09-01T00:00:00.000Z" },
      [anaId, bo],
    );
    await sql`create trigger refuse before insert on gameResults begin select raise(abort, 'refused'); end`.execute(
      running.db,
    );
    const errors = startCleanUpAt(running, "2027-01-01T10:30:00Z");

    await passUntil("2027-01-01T11:00:00Z");
    expect(await outcomeOf(running, "due")).toBeNull();
    expect(errors).toEqual(["Abandoning a game failed: refused"]);

    await sql`drop trigger refuse`.execute(running.db);
    await passUntil("2027-01-01T12:00:00Z");
    expect(await outcomeOf(running, "due")).toBe("abandoned");
    expect(errors).toHaveLength(1);

    fakeOnlyDate();
    expect((await dataOf(await ana.listGames(), LobbySchema)).myGames).toEqual([]);
  });

  it("[result.abandoned#failure] logs one game that fails without its name or players, and abandons the others", async () => {
    const running = await startApp();
    const players = await insertPlayers(running);
    await insertGameOfTwo(running, players, "first");
    await insertGameOfTwo(running, players, "second");
    await sql`create trigger refuse before insert on gameResults when new.gameId = 'first' begin select raise(abort, 'refused'); end`.execute(
      running.db,
    );
    const errors = startCleanUpAt(running, "2027-04-01T10:30:00Z");

    await passUntil("2027-04-01T11:00:00Z");

    expect(await outcomeOf(running, "first")).toBeNull();
    expect(await outcomeOf(running, "second")).toBe("abandoned");
    expect(errors).toEqual(["Abandoning a game failed: refused"]);
  });

  it("[result.abandoned#failure] abandons the due games when deleting the lonely ones fails", async () => {
    const running = await startApp();
    const players = await insertPlayers(running);
    await insertGameOfTwo(running, players, "due");
    const since = "2027-01-01T00:00:00.000Z";
    await insertGame(running.db, { id: "lonely", createdAt: since, aloneSince: since }, [
      players.ana,
    ]);
    await sql`create trigger refuse before delete on games begin select raise(abort, 'refused'); end`.execute(
      running.db,
    );
    const errors = startCleanUpAt(running, "2027-04-01T10:30:00Z");

    await passUntil("2027-04-01T11:00:00Z");

    expect(await outcomeOf(running, "due")).toBe("abandoned");
    expect(await outcomeOf(running, "lonely")).toBeNull();
    expect(errors).toEqual(["The clean-up of lonely games failed: refused"]);
  });

  it("[result.abandoned#steps] keeps a game unfinished when a step is accepted after it was selected", async () => {
    const running = await startApp();
    await insertGameOfTwo(running, await insertPlayers(running), "played", [
      "2027-01-01T10:00:00Z",
    ]);
    startCleanUpAt(running, "2027-04-01T10:30:00Z", {
      playersChanged: running.liveGames.playersChanged,
      changeResult: async (gameId, run, by) => {
        await insertStep(running, gameId, 2, new Date().toISOString());
        return running.liveGames.changeResult(gameId, run, by);
      },
    });

    await passUntil("2027-04-01T11:00:00Z");

    expect(await outcomeOf(running, "played")).toBeNull();
  });

  it("[result.abandoned#steps] sends an open table the result without naming anyone, and refuses its changes", async () => {
    const running = await startApp();
    const players = await insertPlayers(running);
    await insertGameOfTwo(running, players, "open");
    const table = await follower(running.liveGames, "open", players.ana);
    startCleanUpAt(running, "2027-04-01T10:30:00Z");

    await passUntil("2027-04-01T11:00:00Z");

    expect(table.results.at(-1)).toMatchObject({ result: { outcome: "abandoned" }, by: null });
    const sent = await running.liveGames.send(
      "open",
      players.ana,
      moveStand(firstStandId(table.history), 5),
    );
    expect(sent).toEqual({ type: "refused", refusal: "finished" });
    table.stop();
  });

  it("[result.abandoned#steps] finds the due games without reading whole logs", async () => {
    const running = await startApp();
    const query = dueToAbandon(running.db).compile();
    const plan = await running.db.executeQuery<{ detail: string }>(
      CompiledQuery.raw(`explain query plan ${query.sql}`, [...query.parameters]),
    );
    const onSteps = plan.rows
      .map(({ detail }) => detail)
      .filter((detail) => detail.includes("gameSteps"));

    expect(onSteps.length).toBeGreaterThan(0);
    expect(onSteps.every((detail) => detail.startsWith("SEARCH"))).toBe(true);
  });

  it("[result.remove#kept] keeps a finished game that only one player kept two years on", async () => {
    const running = await startApp();
    const { ana, bo } = await insertPlayers(running);
    await insertGameOfTwo(running, { ana, bo }, "both-kept", ["2025-01-01T10:00:00Z"]);
    await insertDraw(running.db, "both-kept", [ana, bo], "2025-01-01T11:00:00.000Z");
    const since = "2025-01-01T12:00:00.000Z";
    await insertGame(running.db, { id: "ana-kept", createdAt: since, aloneSince: since }, [ana]);
    await insertStep(running, "ana-kept", 1, since);
    await insertDraw(running.db, "ana-kept", [ana, bo], since);
    startCleanUpAt(running, "2027-01-01T10:30:00Z");

    await passUntil("2027-01-01T11:00:00Z");

    const past = await listPastGames(running.db, ana, null);
    expect(past.games.map(({ id, result }) => [id, result.outcome])).toEqual([
      ["ana-kept", "drawn"],
      ["both-kept", "drawn"],
    ]);
  });
});
