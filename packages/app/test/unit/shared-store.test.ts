import type { Command } from "@wargaming/core/commands/command.ts";
import { drawReroll, drawRoll } from "@wargaming/core/dice-draw.ts";
import { readGameFile } from "@wargaming/core/game-file.ts";
import { canRedo, canUndo } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type Player as PlayerOf, playersOf } from "@wargaming/core/model/players.ts";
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
import { connectionMessage, OUT_OF_DATE_MESSAGE } from "#/logic/connection-message.ts";
import { PLAYERS_CHANGED_MESSAGE, ROLLS_CHANGED_MESSAGE } from "#/logic/shared-game.ts";
import type { TableEvent } from "#/logic/table-connection.ts";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import type { DiceCommand, RollAsk } from "#/renderer/applied-store.ts";
import { createAppStore } from "#/shell/app-store.ts";
import type { GameFiles } from "#/shell/file-io.ts";
import { saveGame } from "#/shell/game-actions.ts";
import { CANNOT_CHANGE_MESSAGE, openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { saveFactions } from "#/shell/triumph/save-factions.ts";
import { fixedSource, wholeGameOf } from "#test/fixtures/shared-server.ts";
import {
  type FakeConnection,
  settle,
  type TableServer,
  tableServer,
} from "#test/fixtures/table-server.ts";
import { counter, newTriumphGame, sampleList } from "#test/fixtures/triumph-sample.ts";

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

const OTHER_HASH = "f".repeat(14);

/** The event as a server whose code gives other results than this page's would send it. */
function withOtherHash(event: TableEvent): TableEvent {
  switch (event.type) {
    case "step":
      return { ...event, step: { ...event.step, hash: OTHER_HASH } };
    case "game":
      return { ...event, hash: OTHER_HASH };
    default:
      return event;
  }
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

describe("a shared store that loses its connection", () => {
  it("[online.reconnect#missed] shows steps 4 to 8, missed while disconnected, within 10 seconds, and can be changed again", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const moveC = async (step: number) => {
      dispatched(bo, moveCommand(STAND_C, 400, 50 * step));
      await pass(table);
    };
    for (const step of [1, 2, 3]) {
      await moveC(step);
    }
    expect(ana.store.getHistory().step).toBe(3);

    ana.connection.reachable = false;
    ana.connection.drop();
    for (const step of [4, 5, 6, 7, 8]) {
      await moveC(step);
    }
    expect(at(ana, STAND_C)).toEqual({ x: 400, y: 150 });
    await pass(table, 20_000);
    expect(connectionMessage(ana.store.getConnection())).not.toBeNull();
    ana.connection.reachable = true;
    await pass(table, 10_000);

    expect(table.server.history.seq).toBe(8);
    expect(ana.store.getHistory().step).toBe(8);
    expect(at(ana, STAND_C)).toEqual({ x: 400, y: 400 });
    expect(hashState(ana.store.getState())).toBe(hashState(bo.store.getState()));
    expect(ana.connection.follows.at(-1)).toBe(3);
    expect(ana.store.getConnection()).toBe("connected");
    expect(connectionMessage(ana.store.getConnection())).toBeNull();
    expect(ana.store.canChange()).toBe(true);
    expect(ana.messages).toEqual([]);
  });

  it("[online.hash#outdated] a page whose code gives another result for a step is out of date, and can't be changed", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const boConnection = table.connect("Bo");
    let otherResults = false;
    const follow = boConnection.follow;
    boConnection.follow = (lastSeq, listener) =>
      follow(lastSeq, {
        ...listener,
        event: (event) => listener.event(otherResults ? withOtherHash(event) : event),
      });
    const opening = openSharedStore({ connection: boConnection, timers: table.clock });
    table.clock.advance(0);
    const bo = await opening;
    otherResults = true;

    dispatched(ana, moveCommand(STAND_A, 300));
    await pass(table);

    expect(boConnection.follows).toEqual([undefined, undefined]);
    expect(bo.getConnection()).toBe("out-of-date");
    expect(connectionMessage(bo.getConnection())).toEqual({
      text: OUT_OF_DATE_MESSAGE,
      reload: true,
    });
    expect(bo.canChange()).toBe(false);
    expect(bo.dispatch(moveCommand(STAND_B, 500)).ok).toBe(false);
    expect(bo.undo()).toBe(false);
    await pass(table, 20_000);
    expect(bo.getConnection()).toBe("out-of-date");
    expect(positionOf(bo.getState(), STAND_B)).toEqual({ x: 200, y: 0 });
    expect(table.received.map(({ id }) => id)).toEqual([changeId("ana", 1)]);
  });
});

describe("another table's preview", () => {
  it("changes nothing in the store, for now", async () => {
    const table = tableServer(threeStands());
    const connection = table.connect("Bo");
    let tell: (event: TableEvent) => void = () => {};
    const follow = connection.follow;
    connection.follow = (lastSeq, listener) => {
      tell = listener.event;
      return follow(lastSeq, listener);
    };
    const opening = openSharedStore({ connection, timers: table.clock });
    table.clock.advance(0);
    const bo = await opening;
    const messages: string[] = [];
    bo.onMessage((message) => messages.push(message));
    const before = bo.getState();

    const stands = [{ id: STAND_A, position: { x: 150, y: 50 }, facing: 0 }];
    tell({ type: "preview", from: "ana-1", by: "Ana", preview: { stands } });
    await pass(table);

    expect(bo.getState()).toBe(before);
    expect(bo.getConnection()).toBe("connected");
    expect(connection.follows).toEqual([undefined]);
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
    const players = playersOf(ana.store.getState());
    ana.store.savePlayers({ shown: players, players: { players: [] }, imports: [] });
    await pass(table);
    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 0 });
    expect(playersOf(ana.store.getState())).toEqual(players);
    expect(table.received).toHaveLength(1);
    expect(ana.messages).toEqual([CANNOT_CHANGE_MESSAGE, CANNOT_CHANGE_MESSAGE]);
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

describe("the players saved at a shared table", () => {
  function renamed(players: readonly PlayerOf[], seat: number, name: string): PlayerOf[] {
    return players.map((player) => (player.seat === seat ? { ...player, name } : player));
  }

  function names({ store }: Player): string[] {
    return playersOf(store.getState()).map(({ name }) => name);
  }

  function armies({ store }: Player): number {
    return store.getState().stands.length + (store.getState().armies?.length ?? 0);
  }

  function imports(): Command[] {
    return [
      armyImportCommand(1, sampleList(), counter("S")),
      armyImportCommand(2, sampleList(), counter("T")),
    ];
  }

  it("[online.players#both] the browser refuses Bo's save once it has heard of Ana's, with the message once", async () => {
    const table = tableServer(newTriumphGame());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const opened = playersOf(bo.store.getState());

    ana.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 1, "Ann") },
      imports: [],
    });
    await pass(table);
    bo.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 2, "Bob") },
      imports: [],
    });
    await pass(table);

    for (const player of [ana, bo]) {
      expect(names(player)).toEqual(["Ann", "Player 2"]);
    }
    expect(bo.messages).toEqual([PLAYERS_CHANGED_MESSAGE]);
    expect(ana.messages).toEqual([]);
    expect(bo.connection.sends).toEqual([]);
  });

  it("[online.players#both] the server refuses Bo's save when both arrive at once, with the message once", async () => {
    const table = tableServer(newTriumphGame());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const opened = playersOf(bo.store.getState());

    ana.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 1, "Ann") },
      imports: [],
    });
    bo.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 2, "Bob") },
      imports: [],
    });
    expect(names(bo)).toEqual(["Player 1", "Bob"]);
    await pass(table);

    for (const player of [ana, bo]) {
      expect(names(player)).toEqual(["Ann", "Player 2"]);
    }
    expect(bo.messages).toEqual([PLAYERS_CHANGED_MESSAGE]);
    expect(ana.messages).toEqual([]);
  });

  it("[online.players#other-change] Bo's save after Ana moves a stand renames the second player on both tables", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const opened = playersOf(bo.store.getState());

    dispatched(ana, moveCommand(STAND_A, 100));
    await pass(table);
    bo.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 2, "Bob") },
      imports: [],
    });
    await pass(table);

    for (const player of [ana, bo]) {
      expect(names(player)[1]).toBe("Bob");
      expect(at(player, STAND_A)).toEqual({ x: 100, y: 0 });
    }
    expect(bo.messages).toEqual([]);
  });

  it("[online.players#both] a players.set the server refuses takes its two imports with it, on every table", async () => {
    const table = tableServer(newTriumphGame());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const opened = playersOf(bo.store.getState());
    const before = armies(bo);

    ana.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 1, "Ann") },
      imports: [],
    });
    bo.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 2, "Bob") },
      imports: imports(),
    });
    expect(armies(bo)).toBeGreaterThan(before);
    expect(bo.applied.map(({ type }) => type)).toEqual([
      "players.set",
      "army.import",
      "army.import",
    ]);
    await pass(table, 1000);

    for (const player of [ana, bo]) {
      expect(armies(player)).toBe(before);
    }
    expect(table.received.map(({ type }) => type)).toEqual(["command", "command"]);
    expect(table.server.log).toHaveLength(1);
    expect(bo.messages).toEqual([PLAYERS_CHANGED_MESSAGE]);
  });

  it("[online.players#both] a players.set the browser refuses applies and sends none of its imports", async () => {
    const table = tableServer(newTriumphGame());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const opened = playersOf(bo.store.getState());
    const before = armies(bo);

    ana.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 1, "Ann") },
      imports: [],
    });
    await pass(table);
    bo.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 2, "Bob") },
      imports: imports(),
    });
    await pass(table);

    expect(armies(bo)).toBe(before);
    expect(bo.applied.map(({ type }) => type)).toEqual(["players.set"]);
    expect(bo.connection.sends).toEqual([]);
    expect(bo.messages).toEqual([PLAYERS_CHANGED_MESSAGE]);
  });

  it("[online.players#other-change] an accepted players.set sends its imports after the answer, and both tables get the armies", async () => {
    const table = tableServer(newTriumphGame());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const opened = playersOf(bo.store.getState());
    const before = armies(bo);

    bo.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 2, "Bob") },
      imports: imports(),
    });
    expect(bo.connection.sends.map((sent) => sent.length)).toEqual([1]);
    await pass(table);
    await pass(table);

    expect(bo.connection.sends.map((sent) => sent.length)).toEqual([1, 2]);
    expect(table.server.log).toHaveLength(3);
    for (const player of [ana, bo]) {
      expect(armies(player)).toBeGreaterThan(before);
      expect(names(player)).toEqual(["Player 1", "Bob"]);
    }
    expect(hashState(bo.store.getState())).toBe(wholeGameOf(table.server).hash);
  });

  it("[online.players#both] sends nothing for a save that changes nothing", async () => {
    const table = tableServer(newTriumphGame());
    const bo = await sit(table, "Bo");

    bo.store.savePlayers({ shown: playersOf(bo.store.getState()), players: null, imports: [] });
    await pass(table);

    expect(bo.connection.sends).toEqual([]);
    expect(bo.messages).toEqual([]);
  });

  it("[online.players#both] the wizard's refused save before the first roll applies no faction and no list", async () => {
    const table = tableServer(newTriumphGame());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const opened = playersOf(bo.store.getState());
    const before = armies(bo);

    ana.store.savePlayers({
      shown: opened,
      players: { players: renamed(opened, 1, "Ann") },
      imports: [],
    });
    saveFactions(bo.store, opened, { a: "1a", b: "1a" }, imports());
    await pass(table);

    for (const player of [ana, bo]) {
      expect(playersOf(player.store.getState()).map(({ faction }) => faction)).toEqual([
        undefined,
        undefined,
      ]);
      expect(armies(player)).toBe(before);
    }
    expect(bo.messages).toEqual([PLAYERS_CHANGED_MESSAGE]);
  });
});

const TWO_D6: RollAsk = { dice: ["d6", "d6"], target: 4 };
const THREE_D6: RollAsk = { dice: ["d6", "d6", "d6"], target: 4 };

/** Asks for a roll, and gives what its `onRolled` was called with. */
function rolls({ store }: Player, ask: RollAsk): DiceCommand[] {
  const rolled: DiceCommand[] = [];
  store.roll(ask, (command) => rolled.push(command));
  return rolled;
}

function latestRoll({ store }: Player) {
  return store.getState().rolls.at(-1);
}

function diceRolls(commands: readonly Command[]): Command[] {
  return commands.filter(({ type }) => type === "dice.roll" || type === "dice.reroll");
}

describe("rolling at a shared table", () => {
  it("[online.roll-wait#move] shows a move made while the first roll is on its way, and the roll is step 1 and the move step 2", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    table.answerDelay = 2000;
    const heard: boolean[] = [];
    ana.store.subscribe(() => heard.push(ana.store.isRolling()));

    ana.store.roll(TWO_D6);
    expect(ana.store.isRolling()).toBe(true);
    dispatched(ana, moveCommand(STAND_A, 300));
    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 0 });
    await pass(table, 2000);
    await pass(table, 2000);

    expect(table.server.log.map(({ change }) => change.id)).toEqual([
      changeId("ana", 1),
      changeId("ana", 2),
    ]);
    for (const player of [ana, bo]) {
      expect(at(player, STAND_A)).toEqual({ x: 300, y: 0 });
      expect(player.store.getState().rolls).toHaveLength(1);
    }
    expect(ana.store.isRolling()).toBe(false);
    expect([heard[0], heard.at(-1)]).toEqual([true, false]);
  });

  it("[online.roll-wait#other-roll] shows Bo's three dice while Ana's roll waits, then Ana's two", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    table.answerDelay = 1000;
    const anaRolled = rolls(ana, TWO_D6);
    table.answerDelay = 0;
    bo.store.roll(THREE_D6);

    await pass(table);
    expect(latestRoll(ana)?.dice).toHaveLength(3);
    expect(ana.store.isRolling()).toBe(true);
    expect(anaRolled).toEqual([]);

    await pass(table, 1000);
    expect(latestRoll(ana)?.dice).toHaveLength(2);
    expect(ana.store.isRolling()).toBe(false);
    expect(anaRolled.map(({ type }) => type)).toEqual(["dice.roll"]);
    expect(anaRolled[0]?.type === "dice.roll" && anaRolled[0].args.dice).toHaveLength(2);
    expect(diceRolls(ana.applied).map(({ type }) => type)).toEqual(["dice.roll", "dice.roll"]);
  });

  it("[online.roll-wait#dropped] sends a roll lost with the connection again once it is back, as one step", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    table.answerDelay = 100;
    const anaRolled = rolls(ana, TWO_D6);
    ana.connection.reachable = false;
    ana.connection.drop();

    await pass(table, 100);
    expect(table.received).toEqual([]);
    expect(ana.store.isRolling()).toBe(true);
    ana.connection.reachable = true;
    await pass(table, 450);
    expect(ana.store.isRolling()).toBe(true);
    await pass(table, 100);

    expect(ana.connection.sends.flat().map(({ id }) => id)).toEqual([
      changeId("ana", 1),
      changeId("ana", 1),
    ]);
    expect(table.server.log).toHaveLength(1);
    expect(latestRoll(ana)).toEqual(latestRoll(bo));
    expect(ana.store.isRolling()).toBe(false);
    expect(anaRolled).toHaveLength(1);
    expect(diceRolls(ana.applied)).toHaveLength(1);
  });

  it("[online.roll-wait#dropped] a roll applied before the drop arrives at rest with the catch-up, and gives its faces once", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    ana.connection.dropAfterApplying = true;
    const anaRolled = rolls(ana, TWO_D6);

    await pass(table);
    expect(ana.store.isRolling()).toBe(true);
    await pass(table, 500);

    expect(table.server.log).toHaveLength(1);
    expect(table.received.map(({ id }) => id)).toEqual([changeId("ana", 1), changeId("ana", 1)]);
    expect(ana.store.isRolling()).toBe(false);
    expect(anaRolled).toHaveLength(1);
    expect(diceRolls(ana.applied)).toEqual([]);
    expect(latestRoll(ana)?.dice).toHaveLength(2);
  });

  it("tumbles one's own roll once and gives its faces once when its answer comes before its step", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    ana.connection.holdingSteps = true;
    const anaRolled = rolls(ana, TWO_D6);

    await pass(table);
    expect(ana.store.isRolling()).toBe(false);
    expect(latestRoll(ana)?.dice).toHaveLength(2);
    expect(anaRolled).toHaveLength(1);
    expect(diceRolls(ana.applied)).toHaveLength(1);

    ana.connection.releaseSteps();
    expect(anaRolled).toHaveLength(1);
    expect(diceRolls(ana.applied)).toHaveLength(1);
    expect(hashState(ana.store.getState())).toBe(wholeGameOf(table.server).hash);
  });

  it("does nothing on roll, undo or redo while a roll is on its way, and undoes the roll once it arrived", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    dispatched(ana, moveCommand(STAND_A, 300));
    await pass(table);
    table.answerDelay = 1000;
    ana.store.roll(TWO_D6);

    expect([ana.store.undo(), ana.store.redo()]).toEqual([false, false]);
    ana.store.roll(THREE_D6);
    await pass(table, 1000);
    expect(table.received.map(({ type }) => type)).toEqual(["command", "roll"]);

    expect(ana.store.undo()).toBe(true);
    await pass(table, 1000);
    expect(table.received.at(-1)).toMatchObject({ type: "undo", target: changeId("ana", 2) });
    expect(ana.store.getState().rolls).toEqual([]);
    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 0 });
  });

  it("undoes the roll before a refused reroll, with the message once", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    ana.store.roll(THREE_D6);
    await pass(table);

    const boRolled = rolls(bo, { which: "failed" });
    ana.store.roll({ which: "failed" });
    table.answerDelay = 0;
    await pass(table);
    expect(table.server.log.map(({ change }) => change.id)).toEqual([
      changeId("ana", 1),
      changeId("bo", 1),
    ]);
    expect(ana.messages).toEqual([ROLLS_CHANGED_MESSAGE]);
    expect(ana.store.isRolling()).toBe(false);
    expect(boRolled).toHaveLength(1);

    expect(ana.store.undo()).toBe(true);
    await pass(table);
    expect(table.received.at(-1)).toMatchObject({ type: "undo", target: changeId("bo", 1) });
    expect(bo.messages).toEqual(["Ana undid a change"]);
  });

  it("never calls onRolled once disposed", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    table.answerDelay = 100;
    const anaRolled = rolls(ana, TWO_D6);

    ana.store.dispose();
    await pass(table, 100);

    expect(anaRolled).toEqual([]);
  });

  it("asks for no roll while disconnected, and says why", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    ana.connection.reachable = false;
    ana.connection.drop();

    const anaRolled = rolls(ana, TWO_D6);

    expect(ana.messages).toEqual([CANNOT_CHANGE_MESSAGE]);
    expect(ana.store.isRolling()).toBe(false);
    expect(anaRolled).toEqual([]);
  });
});

describe("rolling at a solo table", () => {
  it("draws, applies and gives the commands the Dice panel drew, before it returns", () => {
    const store = createAppStore(threeStands(), fixedSource(7, 123, 4000, 9));
    const drawn = fixedSource(7, 123, 4000, 9);
    const rolled: DiceCommand[] = [];

    store.roll(THREE_D6, (command) => rolled.push(command));
    const first = store.getState().rolls.at(-1);
    store.roll({ which: "failed" }, (command) => rolled.push(command));

    const roll = { type: "dice.roll", args: drawRoll(["d6", "d6", "d6"], 4, drawn) };
    expect(rolled[0]).toEqual(roll);
    const reroll = first && { type: "dice.reroll", args: drawReroll(first, "failed", drawn) };
    expect(rolled[1]).toEqual(reroll);
    expect(store.getHistory().commands).toEqual([roll, reroll]);
    expect(store.isRolling()).toBe(false);
  });
});
