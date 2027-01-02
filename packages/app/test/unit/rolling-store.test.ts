import type { Command } from "@wargaming/core/commands/command.ts";
import { canUndo } from "@wargaming/core/history.ts";
import type { Roll } from "@wargaming/core/model/dice.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  changeId,
  moveCommand,
  STAND_A,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import { createRollingStore, type RollingStore } from "#/shell/rolling-store.ts";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { settle, type TableServer, tableServer } from "#test/fixtures/table-server.ts";

const LATEST: Roll = {
  dice: [
    { kind: "d6", face: 2 },
    { kind: "d6", face: 5 },
  ],
  target: 4,
  reroll: null,
};

/** The game of `online.roll-wait#slow`: its latest roll is D6s showing 2 and 5, with target 4. */
function rolledGame(): GameState {
  return { ...threeStands(), rolls: [LATEST] };
}

type Seat = { store: SharedStore; rolling: RollingStore; shown: boolean[]; applied: Command[] };

async function sit(table: TableServer, username = "Ana"): Promise<Seat> {
  let next = 0;
  const opening = openSharedStore({
    connection: table.connect(username),
    timers: table.clock,
    newId: (): EntityId => changeId(username.toLowerCase(), ++next),
  });
  table.clock.advance(0);
  const store = await opening;
  const rolling = createRollingStore();
  rolling.follow(store, table.clock);
  const seat: Seat = { store, rolling, shown: [], applied: [] };
  rolling.subscribe(({ shown }) => seat.shown.push(shown));
  store.onApplied((command) => seat.applied.push(command));
  return seat;
}

async function pass(table: TableServer, ms: number): Promise<void> {
  await settle();
  table.clock.advance(ms);
  await settle();
}

const shownNow = ({ rolling }: Seat) => rolling.getState().shown;

describe("waiting for one's own roll", () => {
  it("[online.roll-wait#slow] keeps the latest roll while the server takes 2 seconds, reads Rolling… after 1 second and not before, and tumbles the roll once it arrives", async () => {
    const table = tableServer(rolledGame());
    const ana = await sit(table);
    table.answerDelay = 2000;

    ana.store.roll({ dice: ["d6", "d6"], target: 4 });

    expect(ana.store.isRolling()).toBe(true);
    expect(ana.store.getState().rolls).toEqual([LATEST]);
    expect(shownNow(ana)).toBe(false);
    await pass(table, 999);
    expect(shownNow(ana)).toBe(false);
    await pass(table, 1);
    expect(shownNow(ana)).toBe(true);
    expect(ana.store.getState().rolls).toEqual([LATEST]);

    await pass(table, 1000);
    expect(ana.store.isRolling()).toBe(false);
    expect(shownNow(ana)).toBe(false);
    expect(ana.store.getState().rolls).toHaveLength(2);
    expect(ana.applied.map(({ type }) => type)).toEqual(["dice.roll"]);
    expect(canUndo(ana.store.getHistory())).toBe(true);
  });

  it("[online.roll-wait#quick] never reads Rolling… when the server answers within 200 ms", async () => {
    const table = tableServer(rolledGame());
    const ana = await sit(table);
    table.answerDelay = 200;

    ana.store.roll({ dice: ["d6", "d6"], target: 4 });
    await pass(table, 200);
    await pass(table, 2000);

    expect(ana.store.isRolling()).toBe(false);
    expect(ana.applied.map(({ type }) => type)).toEqual(["dice.roll"]);
    expect(ana.shown).not.toContain(true);
  });

  it("takes Rolling… away when the roll is refused", async () => {
    const table = tableServer(rolledGame());
    const bo = await sit(table, "Bo");
    const ana = await sit(table);
    table.answerDelay = 2000;
    bo.store.roll({ dice: ["d6"], target: null });
    ana.store.roll({ which: "failed" });

    await pass(table, 1500);
    expect(shownNow(ana)).toBe(true);
    await pass(table, 500);

    expect(ana.store.isRolling()).toBe(false);
    expect(shownNow(ana)).toBe(false);
    expect(ana.store.getState().rolls).toHaveLength(2);
    expect(table.server.log).toHaveLength(1);
  });

  it("[online.roll-wait#keys] undoes nothing while the roll is on its way, nor when it arrives", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table);
    ana.store.dispatch(moveCommand(STAND_A, 100));
    await pass(table, 0);
    table.answerDelay = 1000;
    ana.store.roll({ dice: ["d6", "d6"], target: 4 });

    expect(ana.store.undo()).toBe(false);
    expect(ana.store.getState().stands.find(({ id }) => id === STAND_A)?.position).toEqual({
      x: 100,
      y: 0,
    });
    await pass(table, 1000);

    expect(ana.store.getState().stands.find(({ id }) => id === STAND_A)?.position).toEqual({
      x: 100,
      y: 0,
    });
    expect(table.received.map(({ type }) => type)).toEqual(["command", "roll"]);
    expect(ana.store.getHistory().step).toBe(2);
  });
});
