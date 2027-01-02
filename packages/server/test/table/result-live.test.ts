import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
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

describe("a move at the same time as the result", () => {
  it("[result.live#order] keeps every step before the result, and tells every table in the same order", async () => {
    let whileStoring: (() => void) | null = null;
    const { running, ana, bo, gameId } = await startWithTable({
      tableStore: (store) => ({
        ...store,
        storeStep: (id, step) => {
          whileStoring?.();
          whileStoring = null;
          return store.storeStep(id, step);
        },
      }),
    });
    const anaTable = follow(clientOf(running, ana), gameId);
    const boClient = clientOf(running, bo);
    const boTable = follow(boClient, gameId);
    const standId = firstStandOf(await wholeGameOf(boTable));
    for (const x of [10, 20, 30]) {
      await boClient.send(gameId, [moveStand(standId, x)]);
    }
    await expect.poll(() => resultCount(boTable), EVENT_WAIT).toBe(1);
    const expected = ["open by null", "step 1", "step 2", "step 3"];

    for (let round = 0; round < ROUNDS; round += 1) {
      // Every other result is sent while the move is being stored, so that the move is sure to come first.
      const result =
        round % 2 === 0
          ? finished(ana, gameId)
          : new Promise<string>((resolve) => {
              whileStoring = () => resolve(finished(ana, gameId));
            });
      const [answers] = await Promise.all([
        boClient.send(gameId, [moveStand(standId, 100 + round)]),
        result,
      ]);
      expect(await result).toBe("finished");
      expect(await reopened(bo, gameId)).toBe("reopened");
      expected.push(...roundOf(answers[0]));
    }

    for (const table of [anaTable, boTable]) {
      await expect.poll(() => resultCount(table), EVENT_WAIT).toBe(1 + 2 * ROUNDS);
      expect(timeline(table)).toEqual(expected);
    }
  });
});

/** What a round is to send: the move's step if it was accepted, then the result and the reopening. */
function roundOf(answer: TableSendAnswer | undefined): string[] {
  const rest = ["finished by Ana", "open by Bob"];
  if (answer?.type === "accepted") {
    return [`step ${answer.seq}`, ...rest];
  }
  expect(answer).toEqual({ type: "refused", refusal: "finished" });
  return rest;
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
