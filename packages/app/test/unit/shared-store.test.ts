import type { Command } from "@wargaming/core/commands/command.ts";
import { readGameFile } from "@wargaming/core/game-file.ts";
import { canRedo, canUndo } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import { unitId } from "@wargaming/core/test/fixtures.ts";
import {
  changeId,
  moveCommand,
  STAND_A,
  STAND_B,
  STAND_C,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import type { ChangedEntities } from "#/logic/changed-entities.ts";
import { createAppStore } from "#/shell/app-store.ts";
import type { GameFiles } from "#/shell/file-io.ts";
import { saveGame } from "#/shell/game-actions.ts";
import { CANNOT_CHANGE_MESSAGE, openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { wholeGameOf } from "#test/fixtures/shared-server.ts";
import {
  type FakeConnection,
  settle,
  type TableServer,
  tableServer,
} from "#test/fixtures/table-server.ts";

type Player = {
  store: SharedStore;
  connection: FakeConnection;
  messages: string[];
  applied: Command[];
  changed: ChangedEntities[];
};

function ids(prefix: string): () => EntityId {
  let next = 0;
  return () => changeId(prefix, ++next);
}

async function sit(table: TableServer, username: string): Promise<Player> {
  const connection = table.connect(username);
  const opening = openSharedStore({
    connection,
    timers: table.clock,
    newId: ids(username.toLowerCase()),
  });
  table.clock.advance(0);
  const store = await opening;
  const player: Player = { store, connection, messages: [], applied: [], changed: [] };
  store.onMessage((message) => player.messages.push(message));
  store.onApplied((command) => player.applied.push(command));
  store.onOthersChanged((changed) => player.changed.push(changed));
  return player;
}

/** Runs the fake clock on by `ms`, letting every answer that falls due arrive. */
async function pass(table: TableServer, ms = 0): Promise<void> {
  await settle();
  table.clock.advance(ms);
  await settle();
}

function positionOf(state: GameState, standId: EntityId) {
  return state.stands.find(({ id }) => id === standId)?.position;
}

function at({ store }: Player, standId: EntityId) {
  return positionOf(store.getState(), standId);
}

function dispatched(player: Player, command: Command): void {
  const result = player.store.dispatch(command);
  if (!result.ok) {
    throw new Error(`expected the command to apply, got ${result.error.code}`);
  }
}

describe("a shared store", () => {
  it("[online.own#at-once] shows a move at once, with Undo enabled, while the answer takes 2 seconds", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    table.answerDelay = 2000;

    dispatched(ana, moveCommand(STAND_A, 300));

    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 0 });
    expect(ana.store.getHistory().step).toBe(1);
    expect(ana.store.canChange()).toBe(true);

    dispatched(ana, moveCommand(STAND_B, 300, 300));
    dispatched(ana, moveCommand(STAND_C, 600, 300));
    await pass(table, 1000);
    expect(ana.connection.sends.map((sent) => sent.length)).toEqual([1]);
    expect(at(ana, STAND_B)).toEqual({ x: 300, y: 300 });
    expect(at(ana, STAND_C)).toEqual({ x: 600, y: 300 });

    await pass(table, 1000);
    expect(ana.connection.sends.map((sent) => sent.length)).toEqual([1, 2]);
    await pass(table, 2000);

    expect(table.server.history.seq).toBe(3);
    expect(ana.store.getHistory().step).toBe(3);
    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 0 });
    expect(at(ana, STAND_C)).toEqual({ x: 600, y: 300 });
    expect(hashState(ana.store.getState())).toBe(wholeGameOf(table.server).hash);
    expect(ana.messages).toEqual([]);
  });

  it("[online.once#resent] applies a change once when its answer is lost and it is sent again", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    ana.connection.dropAfterApplying = true;

    dispatched(ana, { type: "units.move", args: { unitIds: [unitId(0)], by: { x: 100, y: 0 } } });
    await pass(table);
    expect(ana.store.getConnection()).toBe("disconnected");
    await pass(table, 500);

    expect(table.received.map(({ id }) => id)).toEqual([changeId("ana", 1), changeId("ana", 1)]);
    expect(table.server.log).toHaveLength(1);
    for (const player of [ana, bo]) {
      expect(at(player, STAND_A)).toEqual({ x: 100, y: 0 });
      expect(player.messages).toEqual([]);
    }
    expect(ana.store.getConnection()).toBe("connected");
  });

  it("[online.undo#others] undoes and redoes another player's move on both tables, with the messages", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    dispatched(bo, moveCommand(STAND_A, 100));
    await pass(table);

    expect(ana.store.undo()).toBe(true);
    await pass(table);
    expect([at(ana, STAND_A), at(bo, STAND_A)]).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);

    expect(bo.store.redo()).toBe(true);
    await pass(table);
    expect([at(ana, STAND_A), at(bo, STAND_A)]).toEqual([
      { x: 100, y: 0 },
      { x: 100, y: 0 },
    ]);
    expect(bo.messages).toEqual(["Ana undid a change"]);
    expect(ana.messages).toEqual(["Bo redid a change"]);
  });

  it("[online.reconnect#unsent] sends a move caught by the drop once the connection is back", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    table.answerDelay = 100;

    dispatched(ana, moveCommand(STAND_A, 300));
    ana.connection.reachable = false;
    ana.connection.drop();
    await pass(table, 100);
    expect(table.received).toEqual([]);
    expect(ana.store.getConnection()).toBe("disconnected");

    await pass(table, 500 + 1000);
    expect(ana.store.getConnection()).toBe("disconnected");
    ana.connection.reachable = true;
    await pass(table, 2000);
    await pass(table, 100);

    expect(table.server.log.map(({ change }) => change.id)).toEqual([changeId("ana", 1)]);
    expect(at(bo, STAND_A)).toEqual({ x: 300, y: 0 });
    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 0 });
    expect(ana.connection.follows).toEqual([undefined, 0, 0, 0]);
  });

  it("[online.hash#repaired] loads the server's game again when a step's hash differs, with no message", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const boConnection = table.connect("Bo");
    const wrong = threeStands();
    const offBy1mm = {
      ...wrong,
      stands: wrong.stands.map((stand) =>
        stand.id === STAND_B ? { ...stand, position: { x: 201, y: 0 } } : stand,
      ),
    };
    boConnection.wholeGameOverride = { ...wholeGameOf(table.server), base: offBy1mm };
    boConnection.wholeGameOverride.hash = hashState(offBy1mm);
    const opening = openSharedStore({ connection: boConnection, timers: table.clock });
    table.clock.advance(0);
    const bo = await opening;
    const messages: string[] = [];
    bo.onMessage((message) => messages.push(message));
    expect(positionOf(bo.getState(), STAND_B)).toEqual({ x: 201, y: 0 });

    dispatched(ana, moveCommand(STAND_A, 300));
    await pass(table);

    expect(boConnection.follows).toEqual([undefined, undefined]);
    expect(positionOf(bo.getState(), STAND_B)).toEqual({ x: 200, y: 0 });
    expect(positionOf(bo.getState(), STAND_A)).toEqual({ x: 300, y: 0 });
    expect(bo.getConnection()).toBe("connected");
    expect(messages).toEqual([]);
  });
});

describe("what a shared store reports", () => {
  it("calls onApplied for one's own commands and others' live ones, never for a confirmation or a catch-up", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");

    dispatched(ana, moveCommand(STAND_A, 300));
    await pass(table);
    expect(ana.applied).toEqual([moveCommand(STAND_A, 300)]);
    expect(bo.applied).toEqual([moveCommand(STAND_A, 300)]);

    bo.connection.drop();
    dispatched(ana, moveCommand(STAND_B, 300, 300));
    await pass(table, 500);
    expect(at(bo, STAND_B)).toEqual({ x: 300, y: 300 });
    expect(bo.applied).toEqual([moveCommand(STAND_A, 300)]);
    expect(bo.connection.follows).toEqual([undefined, 1]);

    const cy = await sit(table, "Cy");
    expect(cy.applied).toEqual([]);
  });

  it("reports only the pieces another player's step changed, and nothing for one's own", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");

    dispatched(ana, moveCommand(STAND_A, 300));
    await pass(table);

    expect(ana.changed).toEqual([]);
    expect(bo.changed).toHaveLength(1);
    expect([...(bo.changed[0]?.stands ?? [])]).toEqual([STAND_A]);
    expect(bo.changed[0]?.terrain.size).toBe(0);
    expect(bo.changed[0]?.looseTokens.size).toBe(0);
  });

  it("can always be changed at a solo table", () => {
    expect(createAppStore(threeStands()).canChange()).toBe(true);
  });

  it("applies nothing while disconnected, and says why", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    dispatched(ana, moveCommand(STAND_A, 300));
    await pass(table);
    ana.connection.drop();

    expect(ana.store.canChange()).toBe(false);
    expect(ana.store.dispatch(moveCommand(STAND_A, 600))).toEqual({
      ok: false,
      error: { code: "cannot-change", message: CANNOT_CHANGE_MESSAGE },
    });
    expect(ana.store.undo()).toBe(false);
    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 0 });
  });

  it("fails a command as a solo store does, applying nothing", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");

    const result = ana.store.dispatch(moveCommand("N".padEnd(21, "n"), 20));

    expect(result.ok ? undefined : result.error.code).toBe("stand-not-found");
    expect(ana.connection.sends).toEqual([]);
    expect(ana.store.getHistory().step).toBe(0);
  });

  it("keeps its state and history while nothing changes, and saves the step shown", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    dispatched(ana, moveCommand(STAND_A, 300));

    expect(ana.store.getState()).toBe(ana.store.getState());
    expect(ana.store.getHistory()).toBe(ana.store.getHistory());
    ana.store.markSaved();
    expect(ana.store.getHistory()).toMatchObject({ step: 1, saved: 1 });
  });

  it("[online.menu#copy] saves a copy that /play loads with the same state, one step to undo and one to redo, and no usernames", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    dispatched(ana, moveCommand(STAND_A, 300));
    await pass(table);
    dispatched(bo, moveCommand(STAND_B, 300, 300));
    await pass(table);
    expect(ana.store.undo()).toBe(true);
    await pass(table);
    const downloads: string[] = [];
    const files: GameFiles = {
      download: (saved) => downloads.push(saved),
      pick: () => Promise.resolve(null),
      now: () => new Date(2027, 0, 1),
    };

    saveGame(ana.store, files);

    const [text = ""] = downloads;
    const read = readGameFile(text);
    if (!read.ok) {
      throw new Error(`expected the copy to load, got ${read.error.code}`);
    }
    const solo = createAppStore(read.replayed.history.initial);
    solo.load(read.replayed);
    expect(solo.getState()).toEqual(ana.store.getState());
    expect(solo.getHistory().step).toBe(1);
    expect(solo.getHistory().commands).toHaveLength(2);
    expect([canUndo(solo.getHistory()), canRedo(solo.getHistory())]).toEqual([true, true]);
    expect(text).not.toMatch(/Ana|Bo/);
  });

  it("ends its connection and its timers when disposed", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    ana.connection.reachable = false;
    ana.connection.drop();
    expect(table.clock.waiting()).toBe(1);

    ana.store.dispose();

    expect(table.clock.waiting()).toBe(0);
    expect(ana.connection.closed).toBe(true);
  });

  it("keeps trying until the table arrives, and gives up when its signal aborts", async () => {
    const table = tableServer(threeStands());
    const connection = table.connect("Ana");
    connection.reachable = false;
    const giveUp = new AbortController();
    const opening = openSharedStore({ connection, timers: table.clock, signal: giveUp.signal });
    table.clock.advance(0 + 500 + 1000 + 2000);
    expect(connection.follows).toEqual([undefined, undefined, undefined, undefined]);

    giveUp.abort();

    await expect(opening).rejects.toBeDefined();
    expect(table.clock.waiting()).toBe(0);
    expect(connection.closed).toBe(true);
  });
});

describe("the players of a shared store", () => {
  const marks = ({ store }: Player) =>
    store.getPresence().players.map(({ username, connected }) => `${username}: ${connected}`);

  it("[online.presence#arrive] Ana hears Bo connected from his first tab until his second closes", async () => {
    const table = tableServer(threeStands());
    table.players = ["Ana", "Bo"];
    const ana = await sit(table, "Ana");
    expect(marks(ana)).toEqual(["Ana: true", "Bo: false"]);

    const firstTab = await sit(table, "Bo");
    const secondTab = await sit(table, "Bo");
    expect(marks(ana)).toEqual(["Ana: true", "Bo: true"]);

    firstTab.store.dispose();
    expect(marks(ana)).toEqual(["Ana: true", "Bo: true"]);
    secondTab.store.dispose();
    expect(marks(ana)).toEqual(["Ana: true", "Bo: false"]);
    expect(ana.store.getPresence().fresh).toBe(true);
  });

  it("[online.presence#arrive] what it heard before the connection dropped is old until the server sends the players again", async () => {
    const table = tableServer(threeStands());
    table.players = ["Ana", "Bo"];
    const ana = await sit(table, "Ana");
    await sit(table, "Bo");
    let heard = 0;
    ana.store.subscribe(() => {
      heard += 1;
    });

    ana.connection.drop();
    expect(ana.store.getPresence()).toEqual({
      players: [
        { username: "Ana", connected: true },
        { username: "Bo", connected: true },
      ],
      fresh: false,
    });
    expect(heard).toBeGreaterThan(0);

    await pass(table, 500);
    expect(ana.store.getConnection()).toBe("connected");
    expect(ana.store.getPresence().fresh).toBe(true);
  });
});
