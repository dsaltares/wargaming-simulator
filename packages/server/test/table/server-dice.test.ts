import type { Command } from "@wargaming/core/commands/command.ts";
import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import type { DieKind } from "@wargaming/core/model/dice.ts";
import type { Change } from "@wargaming/core/shared/change.ts";
import { applyChange, sharedState } from "@wargaming/core/shared/shared-history.ts";
import { hashRolls, hashState } from "@wargaming/core/shared/state-hash.ts";
import { nanoid } from "nanoid";
import { afterEach, describe, expect, it } from "vitest";
import { createTableStore } from "#/table/table-store.ts";
import type { Browser } from "#test/support/browser.ts";
import {
  type Following,
  follow,
  pageHeaders,
  stepsOf,
  type TableClient,
  tableClient,
  tableOf,
  wholeGameOf,
} from "#test/support/live.ts";
import { createdGame, inviteOf, joinResult } from "#test/support/lobby.ts";
import { playerBrowser } from "#test/support/players.ts";
import { commandChange, undo } from "#test/support/tables.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

let app: TestApp | undefined;
const clients: TableClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await app?.close();
  app = undefined;
});

type Table = { running: TestApp; ana: Browser; bo: Browser; gameId: string };

/** A Generic game of `Ana` and `Bo`, on a server that draws dice from `random`. */
async function startWithTable(random: RandomSource): Promise<Table> {
  const running = await startTestApp({ random });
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

async function followed(running: TestApp, browser: Browser, gameId: string) {
  const client = clientOf(running, browser);
  const table = follow(client, gameId);
  await wholeGameOf(table);
  return { client, table };
}

/** A source that returns `values` in order, then counts up from 100; `calls` says how often it was asked. */
function sourceOf(...values: number[]) {
  const source = { calls: 0, next: () => 0 };
  source.next = () => {
    source.calls += 1;
    return values.shift() ?? 99 + source.calls;
  };
  return source;
}

function rollRequest(dice: DieKind[], target: number | null) {
  return { id: nanoid(), type: "roll", dice, target };
}

function rerollRequest(table: Following) {
  const replaces = hashRolls(sharedState(tableOf(table)).rolls);
  return { id: nanoid(), type: "reroll", which: "failed", replaces };
}

function commandsOf(table: Following): Command[] {
  return stepsOf(table).flatMap(({ change }) =>
    change.type === "command" ? [change.command] : [],
  );
}

function stepCount(running: TestApp, gameId: string): Promise<number> {
  return running.db
    .selectFrom("gameSteps")
    .select("seq")
    .where("gameId", "=", gameId)
    .execute()
    .then((rows) => rows.length);
}

const THREE_D6: DieKind[] = ["d6", "d6", "d6"];
const D6_SHOWING_6 = commandChange({
  type: "dice.roll",
  args: { dice: [{ kind: "d6", face: 6 }], target: null, seed: 1 },
});
const FAILED_REROLLED_TO_6 = commandChange({
  type: "dice.reroll",
  args: { which: "failed", faces: [6], seed: 1 },
});

describe("the server draws the dice", () => {
  it("[online.draw#roll] draws three D6s and a Scatter die from a source that returns 2", async () => {
    const { running, ana, bo, gameId } = await startWithTable(() => 2);
    const anaTable = await followed(running, ana, gameId);
    const boTable = await followed(running, bo, gameId);

    const answers = await anaTable.client.send(gameId, [
      rollRequest(["d6", "d6", "d6", "scatter"], 5),
    ]);

    const roll: Command = {
      type: "dice.roll",
      args: {
        dice: [
          { kind: "d6", face: 3 },
          { kind: "d6", face: 3 },
          { kind: "d6", face: 3 },
          { kind: "scatter", face: 3, heading: 2 },
        ],
        target: 5,
        seed: 2,
      },
    };
    expect(answers).toEqual([{ type: "accepted", seq: 1, command: roll }]);
    for (const { table } of [anaTable, boTable]) {
      await expect.poll(() => stepsOf(table).map(({ seq }) => seq)).toEqual([1]);
      expect(commandsOf(table)).toEqual([roll]);
    }
  });

  it("[online.draw#reroll] rerolls the failed D6s with faces 1 and 6 and seed 5", async () => {
    const source = sourceOf(0, 3, 1, 5, 7, 0, 11, 5);
    const { running, ana, gameId } = await startWithTable(source.next);
    const { client, table } = await followed(running, ana, gameId);
    await client.send(gameId, [rollRequest(["d6", "d6", "d6", "d6"], 4)]);
    await expect.poll(() => stepsOf(table).length).toBe(1);
    expect(
      sharedState(tableOf(table))
        .rolls.at(-1)
        ?.dice.map(({ face }) => face),
    ).toEqual([1, 4, 2, 6]);

    const answers = await client.send(gameId, [rerollRequest(table)]);

    const reroll: Command = {
      type: "dice.reroll",
      args: { which: "failed", faces: [1, 6], seed: 5 },
    };
    expect(answers).toEqual([{ type: "accepted", seq: 2, command: reroll }]);
    await expect.poll(() => commandsOf(table).at(-1)).toEqual(reroll);
  });

  it("[online.draw#limits] refuses a roll of no dice, of 51 D6s, and of one D6 with target 7", async () => {
    const source = sourceOf();
    const { running, ana, gameId } = await startWithTable(source.next);
    const client = clientOf(running, ana);

    const answers = await client.send(gameId, [
      rollRequest([], null),
      rollRequest(
        Array.from({ length: 51 }, () => "d6"),
        null,
      ),
      rollRequest(["d6"], 7),
    ]);

    expect(answers).toEqual(
      Array.from({ length: 3 }, () => ({ type: "refused", refusal: "invalid" })),
    );
    expect(await stepCount(running, gameId)).toBe(0);
    expect(source.calls).toBe(0);
  });

  it("[online.draw#chosen-faces] refuses a browser's dice.roll and dice.reroll, and nobody hears of them", async () => {
    const { running, ana, bo, gameId } = await startWithTable(sourceOf(0, 1, 2, 3).next);
    const anaTable = await followed(running, ana, gameId);
    const boTable = await followed(running, bo, gameId);
    await anaTable.client.send(gameId, [rollRequest(["d6"], 4)]);
    await expect.poll(() => stepsOf(boTable.table).length).toBe(1);
    expect(sharedState(tableOf(boTable.table)).rolls.at(-1)?.dice).toEqual([
      { kind: "d6", face: 1 },
    ]);

    const answers = [
      ...(await anaTable.client.send(gameId, [D6_SHOWING_6])),
      ...(await anaTable.client.send(gameId, [FAILED_REROLLED_TO_6])),
    ];

    expect(answers).toEqual([
      { type: "refused", refusal: "invalid" },
      { type: "refused", refusal: "invalid" },
    ]);
    expect(await stepCount(running, gameId)).toBe(1);
    const [next] = await anaTable.client.send(gameId, [rollRequest(["d6"], null)]);
    expect(next).toMatchObject({ type: "accepted", seq: 2 });
    await expect.poll(() => stepsOf(boTable.table).map(({ seq }) => seq)).toEqual([1, 2]);
    expect(commandsOf(boTable.table).map(({ type }) => type)).toEqual(["dice.roll", "dice.roll"]);
  });

  it("[online.draw#resent] gives every table one roll when a dropped connection asks again", async () => {
    const source = sourceOf(0, 1, 2, 3);
    const { running, ana, bo, gameId } = await startWithTable(source.next);
    const boTable = await followed(running, bo, gameId);
    const dropped = await followed(running, ana, gameId);
    const request = rollRequest(THREE_D6, null);

    const lost = dropped.client.send(gameId, [request]).catch(() => null);
    await expect.poll(() => stepsOf(boTable.table).length).toBe(1);
    await dropped.client.close();
    await lost;
    const anaTable = await followed(running, ana, gameId);
    const answers = await anaTable.client.send(gameId, [request]);

    const roll = commandsOf(boTable.table)[0];
    expect(roll).toMatchObject({ args: { dice: [{ face: 1 }, { face: 2 }, { face: 3 }] } });
    expect(answers).toEqual([{ type: "accepted", seq: 1, command: roll }]);
    expect(await stepCount(running, gameId)).toBe(1);
    for (const { table } of [anaTable, boTable]) {
      expect(sharedState(tableOf(table)).rolls).toHaveLength(1);
      expect(hashState(sharedState(tableOf(table)))).toBe(
        hashState(sharedState(tableOf(boTable.table))),
      );
    }
  });

  it("[online.draw#older] shows a browser's roll and reroll of a game from before the change, with Undo", async () => {
    const { running, ana, gameId } = await startWithTable(() => 0);
    const roll = commandChange({
      type: "dice.roll",
      args: {
        dice: [
          { kind: "d6", face: 2 },
          { kind: "d6", face: 5 },
        ],
        target: 4,
        seed: 9,
      },
    });
    const reroll = commandChange({
      type: "dice.reroll",
      args: { which: "failed", faces: [6], seed: 10 },
    });
    await storeSteps(running, gameId, [roll, reroll]);

    const { table } = await followed(running, ana, gameId);

    const game = await wholeGameOf(table);
    expect(game.entries.map(({ id }) => id)).toEqual([roll.id, reroll.id]);
    expect(game.step).toBe(2);
    const rolls = sharedState(tableOf(table)).rolls;
    expect(rolls.map(({ dice }) => dice.map(({ face }) => face))).toEqual([
      [2, 5],
      [6, 5],
    ]);
  });
});

describe("what the server answers for dice", () => {
  it("answers a resend of a roll that was undone with the seq and command of its step", async () => {
    const { running, ana, gameId } = await startWithTable(sourceOf(0, 1, 2, 3).next);
    const { client, table } = await followed(running, ana, gameId);
    const request = rollRequest(THREE_D6, 4);
    const [first] = await client.send(gameId, [request]);
    await client.send(gameId, [undo(request.id)]);

    const [resent] = await client.send(gameId, [request]);

    expect(first).toMatchObject({ type: "accepted", seq: 1, command: { type: "dice.roll" } });
    expect(resent).toEqual(first);
    await expect.poll(() => stepsOf(table).length).toBe(2);
    expect(sharedState(tableOf(table)).rolls).toEqual([]);
  });

  it("gives one step for two rerolls of the same roll, and refuses the other as rolls-changed", async () => {
    const { running, ana, bo, gameId } = await startWithTable(sourceOf(0, 0, 5, 7).next);
    const anaTable = await followed(running, ana, gameId);
    const boTable = await followed(running, bo, gameId);
    await anaTable.client.send(gameId, [rollRequest(THREE_D6, 4)]);
    await expect.poll(() => stepsOf(boTable.table).length).toBe(1);

    const answers = await Promise.all([
      anaTable.client.send(gameId, [rerollRequest(anaTable.table)]),
      boTable.client.send(gameId, [rerollRequest(boTable.table)]),
    ]);

    expect(
      answers
        .flat()
        .map(({ type }) => type)
        .sort(),
    ).toEqual(["accepted", "refused"]);
    expect(answers.flat()).toContainEqual({ type: "refused", refusal: "rolls-changed" });
    expect(await stepCount(running, gameId)).toBe(2);
  });

  it("refuses a roll from someone without a seat as no-access, and draws nothing", async () => {
    const source = sourceOf();
    const { running, gameId } = await startWithTable(source.next);
    const cy = await playerBrowser(running, "cy@example.com", "Cyd");

    const answers = await clientOf(running, cy).send(gameId, [rollRequest(THREE_D6, null)]);

    expect(answers).toEqual([{ type: "refused", refusal: "no-access" }]);
    expect(source.calls).toBe(0);
  });

  it("refuses a dice command by itself, and accepts the other requests of the same send", async () => {
    const { running, ana, gameId } = await startWithTable(sourceOf(0, 1).next);

    const answers = await clientOf(running, ana).send(gameId, [
      D6_SHOWING_6,
      rollRequest(["d6"], 4),
    ]);

    expect(answers).toEqual([
      { type: "refused", refusal: "invalid" },
      { type: "accepted", seq: 1, command: expect.objectContaining({ type: "dice.roll" }) },
    ]);
  });
});

/** Stores the changes as the game's first steps by `Ana`, as a server from before the change did. */
async function storeSteps(running: TestApp, gameId: string, changes: Change[]): Promise<void> {
  const store = createTableStore(running.db, { log: () => {} });
  let history = await store.openTable(gameId);
  const { id: userId } = await running.db
    .selectFrom("users")
    .select("id")
    .where("username", "=", "Ana")
    .executeTakeFirstOrThrow();
  for (const change of changes) {
    const result = history === null ? null : applyChange(history, change);
    if (result === null || !result.ok) {
      throw new Error("The change doesn't apply");
    }
    history = result.history;
    const state = sharedState(history);
    const step = { seq: history.seq, change, by: "Ana", hash: hashState(state) };
    await store.storeStep(gameId, { step, userId, state });
  }
}
