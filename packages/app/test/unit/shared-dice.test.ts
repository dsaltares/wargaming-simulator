import type { Command } from "@wargaming/core/commands/command.ts";
import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import type { Die } from "@wargaming/core/model/dice.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  changeId,
  moveCommand,
  STAND_B,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import { animateDice, type DiceAnimation } from "#/logic/dice-animation.ts";
import { type DiePose, restPose } from "#/logic/dice-tray.ts";
import { TUMBLE_MS, tumblePose } from "#/logic/dice-tumble.ts";
import { ROLLS_CHANGED_MESSAGE } from "#/logic/shared-game.ts";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import {
  type FakeConnection,
  settle,
  type TableServer,
  tableServer,
} from "#test/fixtures/table-server.ts";

const FRAME_MS = 16;
const SEED = 7;

type Player = {
  store: SharedStore;
  animation: DiceAnimation;
  connection: FakeConnection;
  messages: string[];
};

function ids(prefix: string): () => EntityId {
  let next = 0;
  return () => changeId(prefix, ++next);
}

async function sit(
  table: TableServer,
  username: string,
  prefersReducedMotion = () => false,
): Promise<Player> {
  const connection = table.connect(username);
  const opening = openSharedStore({
    connection,
    timers: table.clock,
    newId: ids(username.toLowerCase()),
  });
  table.clock.advance(0);
  const store = await opening;
  const animation = animateDice({
    store,
    invalidate: () => undefined,
    prefersReducedMotion,
  });
  const player: Player = { store, connection, animation, messages: [] };
  store.onMessage((message) => player.messages.push(message));
  return player;
}

async function pass(table: TableServer, ms = 0): Promise<void> {
  await settle();
  table.clock.advance(ms);
  await settle();
}

function dispatched(player: Player, command: Command): void {
  expect(player.store.dispatch(command).ok).toBe(true);
}

function d6s(faces: number[]): Die[] {
  return faces.map((face) => ({ kind: "d6", face }));
}

const drawQueues = new WeakMap<TableServer, number[]>();

/** A table whose server draws, in turn, the values each `rolled` queues, and 0 once they run out. */
function diceTable(): TableServer {
  const table = tableServer(threeStands());
  const queued: number[] = [];
  const random: RandomSource = () => queued.shift() ?? 0;
  table.server.random = random;
  drawQueues.set(table, queued);
  return table;
}

/** Asks for D6s, queuing the draws that show `faces` with `seed`. */
function rolled(
  table: TableServer,
  player: Player,
  faces: number[],
  seed = SEED,
  target: number | null = null,
): void {
  drawQueues.get(table)?.push(...faces.map((face) => face - 1), seed);
  player.store.roll({ dice: faces.map(() => "d6"), target });
  expect(player.store.isRolling()).toBe(true);
}

/** Passes 16 ms frames on every table until `ms` have passed. */
function frames(players: Player[], ms: number): void {
  for (let passed = 0; passed < ms; passed += FRAME_MS) {
    for (const player of players) {
      player.animation.update(FRAME_MS / 1000);
    }
  }
}

function restOf({ store }: Player, i: number): DiePose {
  const { table, rolls } = store.getState();
  const die = rolls.at(-1)?.dice[i];
  if (die === undefined) {
    throw new Error(`No die ${i}`);
  }
  return restPose(table, i, die);
}

function poses({ store, animation }: Player): (DiePose | undefined)[] {
  const count = store.getState().rolls.at(-1)?.dice.length ?? 0;
  return Array.from({ length: count }, (_, i) => animation.pose(i));
}

function restingPoses(player: Player): DiePose[] {
  return poses(player).map((_, i) => restOf(player, i));
}

function expectPoses(actual: (DiePose | undefined)[], expected: DiePose[]): void {
  expect(actual).toHaveLength(expected.length);
  for (const [i, pose] of expected.entries()) {
    const { position: p, rotation: q } = actual[i] ?? { position: {}, rotation: {} };
    expect(p).toEqual({
      x: expect.closeTo(pose.position.x, 3),
      y: expect.closeTo(pose.position.y, 3),
      z: expect.closeTo(pose.position.z, 3),
    });
    expect(q).toEqual({
      x: expect.closeTo(pose.rotation.x, 5),
      y: expect.closeTo(pose.rotation.y, 5),
      z: expect.closeTo(pose.rotation.z, 5),
      w: expect.closeTo(pose.rotation.w, 5),
    });
  }
}

function tumbling(player: Player, ms: number, seed = SEED): DiePose[] {
  return poses(player).map((_, i) => tumblePose(seed, i, restOf(player, i), ms));
}

describe("dice at a shared table", () => {
  it("[online.dice#both] three D6 that Ana rolls tumble once on each table and rest on the same faces", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");

    rolled(table, ana, [2, 5, 3]);
    await pass(table);

    expectPoses(poses(ana), tumbling(ana, 0));
    expectPoses(poses(bo), tumbling(bo, 0));
    frames([ana, bo], 480);
    expectPoses(poses(ana), tumbling(ana, 480));
    expectPoses(poses(bo), tumbling(bo, 480));
    frames([ana, bo], TUMBLE_MS);
    for (const player of [ana, bo]) {
      expect(player.store.getState().rolls.at(-1)?.dice).toEqual(d6s([2, 5, 3]));
      expectPoses(poses(player), restingPoses(player));
    }
    expect(poses(ana)).toEqual(poses(bo));
  });

  it("[online.dice#late] Cy, opening the table after the roll, sees the three dice at rest from the first frame", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    rolled(table, ana, [2, 5, 3]);
    await pass(table);

    const cy = await sit(table, "Cy");

    expect(cy.store.getState().rolls.at(-1)?.dice).toEqual(d6s([2, 5, 3]));
    expectPoses(poses(cy), restingPoses(cy));
  });

  it("[online.dice#late] a roll caught up on after reconnecting is at rest at once", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    bo.connection.reachable = false;
    bo.connection.drop();

    rolled(table, ana, [2, 5, 3]);
    await pass(table);
    bo.connection.reachable = true;
    await pass(table, 5000);

    expect(bo.store.getConnection()).toBe("connected");
    expect(bo.store.getState().rolls.at(-1)?.dice).toEqual(d6s([2, 5, 3]));
    expectPoses(poses(bo), restingPoses(bo));
  });

  it("[online.dice#meanwhile] Bo's move 300 ms into Ana's roll leaves her dice tumbling until 1200 ms", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    rolled(table, ana, [2, 5, 3]);
    await pass(table);
    frames([ana], 304);

    dispatched(bo, moveCommand(STAND_B, 500));
    await pass(table);

    expect(ana.store.getState().stands.find(({ id }) => id === STAND_B)?.position.x).toBe(500);
    expectPoses(poses(ana), tumbling(ana, 304));
    frames([ana], 800);
    expectPoses(poses(ana), tumbling(ana, 1104));
    frames([ana], TUMBLE_MS - 1104);
    expectPoses(poses(ana), restingPoses(ana));
  });

  it("[online.dice#meanwhile] a move numbered before Ana's roll leaves her dice tumbling", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    dispatched(bo, moveCommand(STAND_B, 500));
    rolled(table, ana, [2, 5, 3]);

    await pass(table);
    frames([ana], 304);

    expect(table.server.log.map(({ change }) => change.id)).toEqual([
      changeId("bo", 1),
      changeId("ana", 1),
    ]);
    expectPoses(poses(ana), tumbling(ana, 304));
  });

  it("shows another player's roll at rest at once to a player who prefers reduced motion", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo", () => true);

    rolled(table, ana, [2, 5, 3]);
    await pass(table);
    frames([bo], FRAME_MS);

    expectPoses(poses(bo), restingPoses(bo));
  });

  it("ends with the same dice at rest on both tables when Ana and Bo roll at the same moment", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");

    rolled(table, ana, [1, 2], 3);
    rolled(table, bo, [6, 6, 6], 4);
    await pass(table);

    expect(table.server.log.map(({ change }) => change.id)).toEqual([
      changeId("ana", 1),
      changeId("bo", 1),
    ]);
    expectPoses(poses(ana), tumbling(ana, 0, 4));
    expectPoses(poses(bo), tumbling(bo, 0, 4));
    frames([ana, bo], TUMBLE_MS);

    const shown = ana.store.getState().rolls;
    expect(bo.store.getState().rolls).toEqual(shown);
    expect(shown.map(({ dice }) => dice.length)).toEqual([2, 3]);
    for (const player of [ana, bo]) {
      expectPoses(poses(player), restingPoses(player));
    }
    expect(poses(ana)).toEqual(poses(bo));
  });

  it("tumbles Ana's own roll when it is numbered after Bo's, rolled just before", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");

    rolled(table, bo, [6, 6, 6], 4);
    rolled(table, ana, [1, 2], 3);
    await pass(table);
    frames([ana], 160);

    expect(table.server.log.map(({ change }) => change.id)).toEqual([
      changeId("bo", 1),
      changeId("ana", 1),
    ]);
    expect(ana.store.getState().rolls.map(({ dice }) => dice.length)).toEqual([3, 2]);
    expectPoses(poses(ana), tumbling(ana, 160, 3));
    frames([ana], 480);
    expectPoses(poses(ana), tumbling(ana, 640, 3));
  });

  it("leaves Bo's dice at rest when the server refuses Ana's reroll of the roll before", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    rolled(table, ana, [1, 4, 2, 6], SEED, 4);
    await pass(table);
    frames([ana, bo], TUMBLE_MS + FRAME_MS);

    rolled(table, bo, [3], SEED, 5);
    ana.store.roll({ which: "failed" });
    await pass(table);
    frames([ana, bo], TUMBLE_MS);

    expect(ana.messages).toEqual([ROLLS_CHANGED_MESSAGE]);
    expect(ana.store.isRolling()).toBe(false);
    expect(ana.store.getState().rolls.at(-1)?.dice).toEqual(d6s([3]));
    expect(ana.animation.pose(1)).toBeUndefined();
    expectPoses(poses(ana), restingPoses(ana));
  });

  it("refuses a dice command dispatched at a shared table, sending nothing", async () => {
    const table = diceTable();
    const ana = await sit(table, "Ana");
    const roll: Command = { type: "dice.roll", args: { dice: d6s([6]), target: null, seed: 1 } };

    expect(ana.store.dispatch(roll).ok).toBe(false);
    expect(
      ana.store.dispatch({ type: "dice.reroll", args: { which: "failed", faces: [6], seed: 1 } })
        .ok,
    ).toBe(false);
    await pass(table);

    expect(table.received).toEqual([]);
    expect(ana.store.getState().rolls).toEqual([]);
  });
});
