import { encodeJson } from "@wargaming/core/codec.ts";
import type { KyselyPlugin } from "kysely";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { listPastGames } from "#/lobby/results.ts";
import type { Browser } from "#test/support/browser.ts";
import { advanceMinutes, fakeDate } from "#test/support/clock.ts";
import {
  createdGame,
  dataOf,
  insertDraw,
  insertGame,
  insertUser,
  joinResult,
  PastGamesSchema,
} from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

async function start(): Promise<TestApp> {
  app = await startTestApp();
  return app;
}

const AnySchema = z.unknown();

type PastGames = z.output<typeof PastGamesSchema>;

async function pastPage(browser: Browser, cursor?: unknown): Promise<PastGames> {
  return dataOf(await browser.pastGames(cursor), PastGamesSchema);
}

/** Every page, following each cursor until there is none. */
async function allPages(browser: Browser): Promise<PastGames[]> {
  const pages = [await pastPage(browser)];
  let cursor = pages[0]?.nextCursor;
  while (cursor) {
    const page = await pastPage(browser, cursor);
    pages.push(page);
    cursor = page.nextCursor;
  }
  return pages;
}

function idsOf(pages: PastGames[]): string[] {
  return pages.flatMap(({ games }) => games.map(({ id }) => id));
}

async function gameOf(creator: Browser, others: Browser[], input: Record<string, unknown>) {
  const id = await createdGame(creator, { game: "generic", seats: 2, ...input });
  for (const other of others) {
    await joinResult(other, { id });
  }
  return id;
}

async function userIdOf(running: TestApp, username: string): Promise<string> {
  const user = await running.db
    .selectFrom("users")
    .select("id")
    .where("username", "=", username)
    .executeTakeFirstOrThrow();
  return user.id;
}

/** `count` games of Ana and Bo, each finished at `finishedAt(index)`, written straight into the database. */
async function finishedGames(
  running: TestApp,
  count: number,
  finishedAt: (index: number) => string,
  prefix = "game",
): Promise<{ ana: Browser; anaId: string; bo: string; ids: string[] }> {
  const ana = await playerBrowser(running, `${prefix}-ana@example.com`, `Ana${prefix}`);
  const anaId = await userIdOf(running, `Ana${prefix}`);
  const bo = await insertUser(running.db, `Bo${prefix}`);
  const ids = Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
  for (const [index, id] of ids.entries()) {
    const createdAt = "2027-01-01T00:00:00.000Z";
    await insertGame(running.db, { id, createdAt }, [anaId, bo]);
    await insertDraw(running.db, id, [anaId, bo], finishedAt(index));
  }
  return { ana, anaId, bo, ids };
}

const SAME_MILLISECOND = () => "2027-01-02T10:00:00.000Z";
const minuteAt = (index: number) => new Date(Date.UTC(2027, 0, 2, 0, index)).toISOString();

describe("the list of past games", () => {
  it("lists the finished games a player is in, finished last first, with the players they had", async () => {
    fakeDate();
    const running = await start();
    const ana = await playerBrowser(running, "ana@example.com", "Ana");
    const bo = await playerBrowser(running, "bo@example.com", "Bob");
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");
    const duel = await gameOf(ana, [bo], { game: "triumph" });
    const skirmish = await gameOf(ana, [bo], { name: "Skirmish" });
    await gameOf(ana, [bo], { name: "Siege" });
    const other = await gameOf(cy, [ana], { name: "Other" });
    await bo.finishGame({
      id: duel,
      players: ["Ana", "Bob"],
      result: { type: "won", winners: ["Bob"] },
    });
    const duelFinishedAt = new Date().toISOString();
    advanceMinutes(60);
    await ana.finishGame({ id: skirmish, players: ["Ana", "Bob"], result: { type: "drawn" } });
    const skirmishFinishedAt = new Date().toISOString();
    advanceMinutes(60);
    await cy.finishGame({ id: other, players: ["Cyd", "Ana"], result: { type: "none" } });
    await ana.leaveGame(duel);
    await ana.leaveGame(other);

    const page = await pastPage(bo);

    expect(page).toEqual({
      games: [
        {
          id: skirmish,
          game: "generic",
          name: "Skirmish",
          result: {
            outcome: "drawn",
            players: [
              { username: "Ana", won: false, conceded: false },
              { username: "Bob", won: false, conceded: false },
            ],
            finishedBy: "Ana",
            finishedAt: skirmishFinishedAt,
          },
        },
        {
          id: duel,
          game: "triumph",
          name: "Bob's game",
          result: {
            outcome: "won",
            players: [
              { username: "Ana", won: false, conceded: false },
              { username: "Bob", won: true, conceded: false },
            ],
            finishedBy: "Bob",
            finishedAt: duelFinishedAt,
          },
        },
      ],
      nextCursor: null,
    });
    expect(idsOf([await pastPage(ana)])).toEqual([skirmish]);
  });

  it("shows a deleted account's player as null, and who finished it as null", async () => {
    const running = await start();
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");
    const di = await playerBrowser(running, "di@example.com", "Dan");
    const id = await gameOf(cy, [di], {});
    await di.finishGame({ id, players: ["Cyd", "Dan"], result: { type: "conceded" } });
    await di.deleteAccount("Dan");

    const [game] = (await pastPage(cy)).games;

    expect(game?.result).toMatchObject({
      players: [
        { username: "Cyd", won: true, conceded: false },
        { username: null, won: false, conceded: true },
      ],
      finishedBy: null,
    });
  });

  it("lists each of 120 games finished in the same millisecond once, 50 at a time", async () => {
    const running = await start();
    const { ana, ids } = await finishedGames(running, 120, SAME_MILLISECOND);

    const pages = await allPages(ana);

    expect(pages.map(({ games }) => games.length)).toEqual([50, 50, 20]);
    expect(idsOf(pages).toSorted()).toEqual(ids.toSorted());
  });

  it("gives the last page no cursor with exactly 50 and exactly 100 games", async () => {
    const running = await start();
    const fifty = await finishedGames(running, 50, minuteAt, "fifty");
    const hundred = await finishedGames(running, 100, SAME_MILLISECOND, "hundred");

    const sizes = [await allPages(fifty.ana), await allPages(hundred.ana)].map((pages) =>
      pages.map(({ games }) => games.length),
    );

    expect(sizes).toEqual([[50], [50, 50]]);
  });

  it("neither repeats nor leaves out a row when a game is finished between two pages", async () => {
    const running = await start();
    const { ana, anaId, bo, ids } = await finishedGames(running, 60, minuteAt);
    const first = await pastPage(ana);
    await insertGame(running.db, { id: "later", createdAt: minuteAt(0) }, [anaId, bo]);
    await insertDraw(running.db, "later", [anaId, bo], minuteAt(100));

    const second = await pastPage(ana, first.nextCursor);

    expect(idsOf([first, second])).toHaveLength(60);
    expect(idsOf([first, second]).toSorted()).toEqual(ids.toSorted());
    expect(second.nextCursor).toBeNull();
    expect(idsOf([await pastPage(ana)])[0]).toBe("later");
  });

  it("refuses a cursor that isn't one, and gives an empty page after a cursor before every game", async () => {
    const running = await start();
    const { ana } = await finishedGames(running, 3, minuteAt);
    const altered = [
      "garbage",
      42,
      { finishedAt: "nope", id: "game-1" },
      { finishedAt: minuteAt(1) },
      { finishedAt: minuteAt(1), id: 7 },
      { finishedAt: minuteAt(1), id: "game-1", extra: true },
    ];

    const statuses: number[] = [];
    for (const cursor of altered) {
      statuses.push((await ana.pastGames(cursor)).status);
    }
    const before = await pastPage(ana, { finishedAt: "1970-01-01T00:00:00.000Z", id: "game-1" });

    expect(statuses).toEqual(altered.map(() => 400));
    expect(before).toEqual({ games: [], nextCursor: null });
  });

  it("answers the input as the app's infinite query sends it, with the way it pages", async () => {
    const running = await start();
    const { ana } = await finishedGames(running, 60, minuteAt);
    const first = await pastPage(ana);
    const input = encodeJson(AnySchema, { cursor: first.nextCursor, direction: "forward" });

    const response = await ana.fetch(`/api/trpc/lobby.past?input=${encodeURIComponent(input)}`);

    expect((await dataOf(response, PastGamesSchema)).games).toHaveLength(10);
  });

  it("reads a page of 50 games with three queries, not one per game", async () => {
    const running = await start();
    const { anaId } = await finishedGames(running, 120, SAME_MILLISECOND);
    let queries = 0;
    const counter: KyselyPlugin = {
      transformQuery: ({ node }) => {
        queries++;
        return node;
      },
      transformResult: async ({ result }) => result,
    };

    const page = await listPastGames(running.db.withPlugin(counter), anaId, null);

    expect(page.games).toHaveLength(50);
    expect(queries).toBe(3);
  });
});
