import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { TableStore } from "#/table/table-store.ts";
import type { TableSendAnswer } from "#/trpc/router.ts";
import type { Browser } from "#test/support/browser.ts";
import {
  type Following,
  firstStandOf,
  follow,
  pageHeaders,
  type TableClient,
  tableClient,
  wholeGameOf,
} from "#test/support/live.ts";
import { createdGame, dataOf, inviteOf, joinResult } from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { moveStand } from "#test/support/tables.ts";
import { startTestApp, type TestApp, type TestAppOptions } from "#test/support/test-app.ts";

let app: TestApp | undefined;
const clients: TableClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await app?.close();
  app = undefined;
});

const ROUNDS = 20;
const EVENT_WAIT = { timeout: 5_000 };
const PLAYERS = ["Ana", "Bob"];
const FinishedSchema = z.strictObject({ result: z.string() });
const ReopenedSchema = z.strictObject({ result: z.string() });

type Table = { running: TestApp; ana: Browser; bo: Browser; gameId: string };

/** A Generic game of `Ana` and `Bob`. */
async function startWithTable(options?: TestAppOptions): Promise<Table> {
  const running = await startTestApp(options);
  app = running;
  const ana = await playerBrowser(running, "ana@example.com", "Ana");
  const bo = await playerBrowser(running, "bo@example.com", "Bob");
  const gameId = await createdGame(ana, { game: "generic", seats: 2 });
  await joinResult(bo, { id: gameId, invite: await inviteOf(ana, gameId) });
  return { running, ana, bo, gameId };
}

function clientOf(running: TestApp, browser: Browser): TableClient {
  const client = tableClient(running, pageHeaders(running, browser));
  clients.push(client);
  return client;
}

async function finished(browser: Browser, id: string): Promise<string> {
  const input = { id, players: PLAYERS, result: { type: "drawn" } };
  return (await dataOf(await browser.finishGame(input), FinishedSchema)).result;
}

async function reopened(browser: Browser, id: string): Promise<string> {
  return (await dataOf(await browser.reopenGame(id), ReopenedSchema)).result;
}

/** The steps and results a follower was sent, in order, as text. */
function timeline(following: Following): string[] {
  return following.events.flatMap(({ data }) => {
    if (data.type === "step") {
      return [`step ${data.step.seq}`];
    }
    if (data.type === "result") {
      return [data.result === null ? `open by ${data.by}` : `finished by ${data.by}`];
    }
    return [];
  });
}

function resultCount(following: Following): number {
  return following.events.filter(({ data }) => data.type === "result").length;
}

function lastResultOf(following: Following) {
  const results = following.events.flatMap(({ data }) => (data.type === "result" ? [data] : []));
  return results.at(-1);
}

/** Runs once, while the live games store a step or read a result, then is cleared. */
const hooks: { whileStoring: (() => void) | null; whileReading: (() => void) | null } = {
  whileStoring: null,
  whileReading: null,
};

function hookedStore(store: TableStore): TableStore {
  const once = (name: keyof typeof hooks) => {
    hooks[name]?.();
    hooks[name] = null;
  };
  return {
    ...store,
    storeStep: (id, step) => {
      once("whileStoring");
      return store.storeStep(id, step);
    },
    resultOf: (id) => {
      once("whileReading");
      return store.resultOf(id);
    },
  };
}

/** Starts `second` while `hook` runs inside the game's queue for `first`, so that `first` is sure to come first. */
function during<T, U>(
  hook: keyof typeof hooks,
  first: () => Promise<T>,
  second: () => Promise<U>,
): [Promise<T>, Promise<U>] {
  const started = new Promise<U>((resolve) => {
    hooks[hook] = () => resolve(second());
  });
  return [first(), started];
}

describe("a move at the same time as the result", () => {
  it("[result.live#order] keeps every step before the result, and tells every table in the same order", async () => {
    const { running, ana, bo, gameId } = await startWithTable({ tableStore: hookedStore });
    const anaTable = follow(clientOf(running, ana), gameId);
    const boClient = clientOf(running, bo);
    const boTable = follow(boClient, gameId);
    const standId = firstStandOf(await wholeGameOf(boTable));
    for (const x of [10, 20, 30]) {
      await boClient.send(gameId, [moveStand(standId, x)]);
    }
    await expect.poll(() => resultCount(boTable), EVENT_WAIT).toBe(1);
    const expected = ["open by null", "step 1", "step 2", "step 3"];
    const outcomes: string[] = [];

    for (let round = 0; round < ROUNDS; round += 1) {
      const move = () => boClient.send(gameId, [moveStand(standId, 100 + round)]);
      const finish = () => finished(ana, gameId);
      const { answer, result } = await together(round, move, finish);
      expect(result).toBe("finished");
      outcomes.push(outcomeOf(answer));
      expected.push(...stepOf(answer), "finished by Ana", "open by Bob");
      expect(await reopened(bo, gameId)).toBe("reopened");
    }

    expect(outcomes).toEqual(
      Array.from({ length: ROUNDS }, (_, round) => (round % 2 === 1 ? "accepted" : "finished")),
    );
    for (const table of [anaTable, boTable]) {
      await expect.poll(() => resultCount(table), EVENT_WAIT).toBe(1 + 2 * ROUNDS);
      expect(timeline(table)).toEqual(expected);
    }
  });
});

/** On odd rounds the result is sent while the move is stored, and otherwise the move while the result is read. */
async function together(
  round: number,
  move: () => Promise<TableSendAnswer[]>,
  finish: () => Promise<string>,
) {
  const [answers, result] =
    round % 2 === 1
      ? during("whileStoring", move, finish)
      : swapped(during("whileReading", finish, move));
  return { answer: (await answers)[0], result: await result };
}

function swapped<T, U>([first, second]: [T, U]): [U, T] {
  return [second, first];
}

function outcomeOf(answer: TableSendAnswer | undefined): string {
  return answer?.type === "refused" ? answer.refusal : "accepted";
}

/** The step an accepted move is to be sent as. */
function stepOf(answer: TableSendAnswer | undefined): string[] {
  return answer?.type === "accepted" ? [`step ${answer.seq}`] : [];
}

describe("the result at a table's start", () => {
  it("sends the present result to a table that goes on from its last step, and keeps naming that step", async () => {
    const { running, ana, gameId } = await startWithTable();
    const client = clientOf(running, ana);
    const first = follow(client, gameId);
    const standId = firstStandOf(await wholeGameOf(first));
    await client.send(gameId, [moveStand(standId, 100)]);
    await expect.poll(() => first.events.length, EVENT_WAIT).toBeGreaterThanOrEqual(4);
    const lastId = first.events.at(-1)?.id;
    first.stop();

    const open = follow(client, gameId, lastId);
    await expect
      .poll(() => lastResultOf(open), EVENT_WAIT)
      .toEqual({
        type: "result",
        result: null,
        by: null,
      });
    open.stop();
    expect(await finished(ana, gameId)).toBe("finished");
    const closed = follow(client, gameId, lastId);
    await expect.poll(() => lastResultOf(closed)?.result?.outcome, EVENT_WAIT).toBe("drawn");

    expect(lastId).toBe("1");
    expect(lastResultOf(closed)?.by).toBeNull();
    expect(closed.events.map(({ id }) => id)).toEqual(closed.events.map(() => "1"));
    expect(closed.events.some(({ data }) => data.type === "game")).toBe(false);
  });
});
