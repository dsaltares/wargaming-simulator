import { encodeJson } from "@wargaming/core/codec.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { type GameState, GameStateSchema } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { sharedState } from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import { standAt, unitId, unitOf } from "@wargaming/core/test/fixtures.ts";
import {
  changeId,
  commandChange,
  moveChange,
  playersChange,
  STAND_A,
  STAND_B,
  STAND_C,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  changesToSend,
  connectionBack,
  connectionLost,
  loadWholeGame,
  makeChange,
  openSharedGame,
  PLAYERS_CHANGED_MESSAGE,
  receiveAnswer,
  receiveStep,
  redoChange,
  type SharedGame,
  shownHistory,
  shownState,
  TAKEN_BACK_MESSAGE,
  undoChange,
} from "#/logic/shared-game.ts";
import { answerOf } from "#/logic/table-connection.ts";
import {
  openTable,
  type SimulatedServer,
  serverReceives,
  simulatedServer,
  type Table,
  tableHears,
  tableMakes,
  tableSends,
  wholeGameOf,
} from "#test/fixtures/shared-server.ts";

const UNIT_A = unitId(0);
const ROUND: Base = { shape: "round", diameter: 25 };

function positionOf(state: GameState, standId: EntityId) {
  return state.stands.find(({ id }) => id === standId)?.position;
}

function shownPosition(table: Table, standId: EntityId) {
  return positionOf(shownState(table.game), standId);
}

function moveUnit(id: string, unit: EntityId, y: number): ReturnType<typeof commandChange> {
  return commandChange(id, { type: "units.move", args: { unitIds: [unit], by: { x: 0, y } } });
}

function addUnit(id: string, name: string, x: number): ReturnType<typeof commandChange> {
  const stand = standAt(`${name}S`.padEnd(21, "s"), ROUND, x, 300);
  const command: Command = {
    type: "unit.add",
    args: { unit: unitOf(`${name}U`.padEnd(21, "u"), [stand.id]), stands: [stand] },
  };
  return commandChange(id, command);
}

function serverWith(...moves: [string, EntityId, number][]): SimulatedServer {
  const server = simulatedServer(threeStands());
  for (const [id, stand, x] of moves) {
    serverReceives(server, moveChange(id, stand, x), "Bo");
  }
  return server;
}

function text(state: GameState): string {
  return encodeJson(GameStateSchema, state);
}

describe("two tables over one server", () => {
  it("[online.own#both-stay] shows both moves from step 1 on, and no message", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");
    tableMakes(ana, moveChange(changeId("ana", 1), STAND_A, 0, 300));

    tableMakes(bo, moveChange(changeId("bo", 1), STAND_B, 200, 300));
    tableSends(bo, server);
    tableHears(ana, server);

    expect(ana.game.confirmed.seq).toBe(1);
    expect(shownPosition(ana, STAND_A)).toEqual({ x: 0, y: 300 });
    expect(shownPosition(ana, STAND_B)).toEqual({ x: 200, y: 300 });

    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);

    for (const table of [ana, bo]) {
      expect(table.game.confirmed.seq).toBe(2);
      expect(shownPosition(table, STAND_A)).toEqual({ x: 0, y: 300 });
      expect(shownPosition(table, STAND_B)).toEqual({ x: 200, y: 300 });
      expect(table.game.pending).toEqual([]);
      expect(table.messages).toEqual([]);
    }
  });

  it("[online.own#taken-back] removes U from both tables, with the message once for Ana", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(
      bo,
      commandChange(changeId("bo", 1), { type: "units.remove", args: { unitIds: [UNIT_A] } }),
    );
    tableMakes(ana, moveUnit(changeId("ana", 1), UNIT_A, 100));
    tableSends(bo, server);
    tableSends(ana, server);
    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);

    for (const table of [ana, bo]) {
      expect(shownPosition(table, STAND_A)).toBeUndefined();
      expect(shownState(table.game).units.map(({ id }) => id)).not.toContain(UNIT_A);
    }
    expect(ana.messages).toEqual([TAKEN_BACK_MESSAGE]);
    expect(bo.messages).toEqual([]);
  });

  it("[online.undo#same-time] undoes only the second move, and gives neither the message", () => {
    const server = serverWith([changeId("m", 1), STAND_A, 100], [changeId("m", 2), STAND_B, 300]);
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(ana, undoChange(ana.game, changeId("ana", 1)));
    tableMakes(bo, undoChange(bo.game, changeId("bo", 1)));
    tableSends(ana, server);
    tableSends(bo, server);
    tableHears(ana, server);
    tableHears(bo, server);

    expect(server.log).toHaveLength(3);
    for (const table of [ana, bo]) {
      expect(shownPosition(table, STAND_A)).toEqual({ x: 100, y: 0 });
      expect(shownPosition(table, STAND_B)).toEqual({ x: 200, y: 0 });
      expect(table.messages).not.toContain(TAKEN_BACK_MESSAGE);
      expect(table.game.pending).toEqual([]);
    }
    expect(bo.messages).toEqual(["Ana undid a change"]);
  });

  it("[online.undo#overtaken] keeps both moves, and gives Ana the message", () => {
    const server = serverWith([changeId("m", 1), STAND_A, 100]);
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(bo, moveChange(changeId("bo", 1), STAND_B, 300));
    tableMakes(ana, undoChange(ana.game, changeId("ana", 1)));
    expect(shownPosition(ana, STAND_A)).toEqual({ x: 0, y: 0 });
    tableSends(bo, server);
    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);

    for (const table of [ana, bo]) {
      expect(shownPosition(table, STAND_A)).toEqual({ x: 100, y: 0 });
      expect(shownPosition(table, STAND_B)).toEqual({ x: 300, y: 0 });
    }
    expect(ana.messages).toEqual([TAKEN_BACK_MESSAGE]);
    expect(bo.messages).toEqual([]);
  });

  it("[online.hash#simultaneous] keeps both units, without a reload or a message", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(ana, addUnit(changeId("ana", 1), "Ana", 0));
    tableMakes(bo, addUnit(changeId("bo", 1), "Bo", 600));
    tableSends(bo, server);
    tableHears(ana, server);
    tableHears(bo, server);
    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);

    const serverText = text(sharedState(server.history));
    for (const table of [ana, bo]) {
      expect(shownState(table.game).units).toHaveLength(5);
      expect(table.game.wantsWholeGame).toBe(false);
      expect(table.game.connection).toBe("connected");
      expect(table.messages).toEqual([]);
      expect(text(shownState(table.game))).toBe(serverText);
    }
  });
});

describe("a shared game's changes and answers", () => {
  it("takes back a change that depends on a refused one, with each refusal's message once", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(
      bo,
      commandChange(changeId("bo", 1), { type: "units.remove", args: { unitIds: [UNIT_A] } }),
    );
    tableMakes(ana, moveUnit(changeId("ana", 1), UNIT_A, 100));
    tableMakes(ana, moveUnit(changeId("ana", 2), UNIT_A, 100));
    expect(shownPosition(ana, STAND_A)).toEqual({ x: 0, y: 200 });
    tableSends(bo, server);
    tableHears(ana, server);

    expect(shownPosition(ana, STAND_A)).toBeUndefined();
    tableSends(ana, server);
    const answer = serverReceives(server, moveUnit(changeId("ana", 1), UNIT_A, 100), "Ana");
    const again = receiveAnswer(ana.game, changeId("ana", 1), answer);

    expect(ana.messages).toEqual([TAKEN_BACK_MESSAGE, TAKEN_BACK_MESSAGE]);
    expect(again.messages).toEqual([]);
    expect(ana.game.pending).toEqual([]);
  });

  it("gives the players' message for players-changed, and none for already-done", () => {
    const game = openSharedGame(wholeGameOf(serverWith()));
    const players = [
      { seat: 1, name: "Ann", colour: "red" },
      { seat: 2, name: "Bob", colour: "blue" },
    ] as const;
    const change = playersChange(changeId("ana", 1), shownState(game), [...players]);
    const made = makeChange(game, change);
    if (!made.ok) {
      throw new Error(made.refusal);
    }

    const refused = receiveAnswer(made.game, change.id, {
      accepted: false,
      refusal: "players-changed",
    });
    const done = receiveAnswer(made.game, change.id, { accepted: false, refusal: "already-done" });

    expect(refused.messages).toEqual([PLAYERS_CHANGED_MESSAGE]);
    expect(refused.game.pending).toEqual([]);
    expect(playersOf(shownState(refused.game))).toEqual(playersOf(shownState(game)));
    expect(done.messages).toEqual([]);
  });

  it("refuses at once a change that fails on what is shown", () => {
    const game = openSharedGame(wholeGameOf(serverWith()));

    expect(makeChange(game, moveChange(changeId("ana", 1), "Z".padEnd(21, "z"), 0))).toEqual({
      ok: false,
      refusal: "stand-not-found",
    });
  });

  it("changes nothing for a resent change, a step that arrives twice or an old answer", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    const move = moveChange(changeId("ana", 1), STAND_A, 100);
    tableMakes(ana, move);
    const before = ana.game;

    tableMakes(ana, move);
    expect(ana.game).toBe(before);

    tableSends(ana, server);
    tableHears(ana, server);
    const heard = ana.game;
    const [step] = server.log;
    if (step === undefined) {
      throw new Error("expected a step");
    }

    expect(receiveStep(heard, step)).toEqual({ game: heard, messages: [] });
    expect(receiveAnswer(heard, move.id, { accepted: true, seq: 1 })).toEqual({
      game: heard,
      messages: [],
    });
    expect(shownPosition(ana, STAND_A)).toEqual({ x: 100, y: 0 });
  });

  it("names another player's undo and redo, but not one's own", () => {
    const server = serverWith([changeId("m", 1), STAND_A, 100]);
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(ana, undoChange(ana.game, changeId("ana", 1)));
    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);
    tableMakes(ana, redoChange(ana.game, changeId("ana", 2)));
    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);

    expect(bo.messages).toEqual(["Ana undid a change", "Ana redid a change"]);
    expect(ana.messages).toEqual([]);
  });

  it("names the right commands to undo and redo while others are pending", () => {
    const server = serverWith([changeId("m", 1), STAND_A, 100]);
    const ana = openTable(server, "Ana");
    tableMakes(ana, moveChange(changeId("ana", 1), STAND_B, 300));

    expect(undoChange(ana.game, changeId("ana", 2))).toEqual({
      id: changeId("ana", 2),
      type: "undo",
      target: changeId("ana", 1),
    });
    expect(redoChange(ana.game, changeId("ana", 2))).toBeUndefined();

    tableMakes(ana, undoChange(ana.game, changeId("ana", 2)));
    tableMakes(ana, undoChange(ana.game, changeId("ana", 3)));

    expect(shownHistory(ana.game).step).toBe(0);
    expect(undoChange(ana.game, changeId("ana", 4))).toBeUndefined();
    expect(redoChange(ana.game, changeId("ana", 4))).toEqual({
      id: changeId("ana", 4),
      type: "redo",
      target: changeId("m", 1),
    });
  });
});

describe("the changes that come with a players.set", () => {
  const renameFirst = [
    { seat: 1, name: "Ann", colour: "red" },
    { seat: 2, name: "Player 2", colour: "blue" },
  ] as const;
  const renameSecond = [
    { seat: 1, name: "Player 1", colour: "red" },
    { seat: 2, name: "Bob", colour: "blue" },
  ] as const;
  const boSet = changeId("bo", 2);

  function made(result: ReturnType<typeof makeChange>): SharedGame {
    if (!result.ok) {
      throw new Error(result.refusal);
    }
    return result.game;
  }

  /** Bo's move, then his players.set with two moves that come with it, then another move. */
  function boSaves(server: SimulatedServer): SharedGame {
    const opened = openSharedGame(wholeGameOf(server));
    const set = playersChange(boSet, shownState(opened), [...renameSecond]);
    return [
      { change: moveChange(changeId("bo", 1), STAND_C, 500) },
      { change: set },
      { change: moveChange(changeId("bo", 3), STAND_A, 100), after: boSet },
      { change: moveChange(changeId("bo", 4), STAND_B, 300), after: boSet },
      { change: moveChange(changeId("bo", 5), STAND_C, 600) },
    ].reduce((game, { change, after }) => made(makeChange(game, change, after)), opened);
  }

  const ids = (changes: readonly { id: string }[]) => changes.map(({ id }) => id);

  it("[online.players#both] sends the players.set alone, and what comes with it and after it once it is accepted", () => {
    const game = boSaves(serverWith());

    expect(ids(changesToSend(game))).toEqual([changeId("bo", 1), boSet]);
    const numbered = receiveAnswer(game, changeId("bo", 1), { accepted: true, seq: 1 }).game;
    expect(ids(changesToSend(numbered))).toEqual([boSet]);

    const accepted = receiveAnswer(numbered, boSet, { accepted: true, seq: 2 }).game;
    expect(ids(changesToSend(accepted))).toEqual([
      changeId("bo", 3),
      changeId("bo", 4),
      changeId("bo", 5),
    ]);
  });

  it("[online.players#both] drops what came with a refused players.set, and keeps the rest", () => {
    const game = boSaves(serverWith());

    const refused = receiveAnswer(game, boSet, { accepted: false, refusal: "players-changed" });

    expect(refused.messages).toEqual([PLAYERS_CHANGED_MESSAGE]);
    expect(ids(refused.game.pending.map(({ change }) => change))).toEqual([
      changeId("bo", 1),
      changeId("bo", 5),
    ]);
    expect(positionOf(shownState(refused.game), STAND_A)).toEqual({ x: 0, y: 0 });
    expect(positionOf(shownState(refused.game), STAND_C)).toEqual({ x: 600, y: 0 });
  });

  it("[online.players#both] shows nothing of what came with a players.set that another's step made fail", () => {
    const server = serverWith();
    const game = boSaves(server);
    expect(positionOf(shownState(game), STAND_A)).toEqual({ x: 100, y: 0 });
    const opened = openSharedGame(wholeGameOf(serverWith()));

    serverReceives(
      server,
      playersChange(changeId("ana", 1), shownState(opened), [...renameFirst]),
      "Ana",
    );
    const heard = server.log.reduce((current, step) => receiveStep(current, step).game, game);

    expect(playersOf(shownState(heard)).map(({ name }) => name)).toEqual(["Ann", "Player 2"]);
    expect(positionOf(shownState(heard), STAND_A)).toEqual({ x: 0, y: 0 });
    expect(positionOf(shownState(heard), STAND_B)).toEqual({ x: 200, y: 0 });
    expect(positionOf(shownState(heard), STAND_C)).toEqual({ x: 600, y: 0 });
  });
});

describe("a shared game's hash and whole game", () => {
  it("[online.hash#simultaneous] compares the hash with the confirmed state, not the shown one", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    tableMakes(ana, moveChange(changeId("ana", 1), STAND_A, 0, 300));
    serverReceives(server, moveChange(changeId("bo", 1), STAND_B, 200, 300), "Bo");

    tableHears(ana, server);

    expect(hashState(shownState(ana.game))).not.toBe(server.log[0]?.hash);
    expect(ana.game.wantsWholeGame).toBe(false);
  });

  it("asks for the whole game after a hash that differs, and ignores steps until it loads", () => {
    const server = serverWith([changeId("m", 1), STAND_A, 100]);
    const game = openSharedGame(wholeGameOf(simulatedServer(threeStands())));
    const [step] = server.log;
    if (step === undefined) {
      throw new Error("expected a step");
    }

    const differs = receiveStep(game, { ...step, hash: "0".repeat(14) }).game;
    expect(differs.wantsWholeGame).toBe(true);
    expect(differs.confirmed.seq).toBe(0);
    expect(receiveStep(differs, step).game).toBe(differs);

    const loaded = loadWholeGame(differs, wholeGameOf(server)).game;
    expect(loaded.wantsWholeGame).toBe(false);
    expect(loaded.connection).toBe("connected");
    expect(positionOf(sharedState(loaded.confirmed), STAND_A)).toEqual({ x: 100, y: 0 });
  });

  it("asks for the whole game after a step it can't apply, or one after a gap", () => {
    const server = serverWith([changeId("m", 1), STAND_A, 100], [changeId("m", 2), STAND_B, 300]);
    const game = openSharedGame(wholeGameOf(simulatedServer(threeStands())));
    const [first, second] = server.log;
    if (first === undefined || second === undefined) {
      throw new Error("expected two steps");
    }
    const unknown = moveChange(changeId("m", 1), "Z".padEnd(21, "z"), 0);

    expect(receiveStep(game, second).game.wantsWholeGame).toBe(true);
    expect(receiveStep(game, { ...first, change: unknown }).game.wantsWholeGame).toBe(true);
  });

  it("is out of date after a second difference in a row, and stays so", () => {
    const server = serverWith([changeId("m", 1), STAND_A, 100]);
    const whole = wholeGameOf(server);
    const wrong = { ...whole, hash: "0".repeat(14) };

    const first = openSharedGame(wrong);
    expect(first.wantsWholeGame).toBe(true);
    expect(first.connection).toBe("connected");

    const second = loadWholeGame(first, wrong).game;
    expect(second.connection).toBe("out-of-date");
    expect(second.wantsWholeGame).toBe(false);
    expect(connectionBack(connectionLost(second)).connection).toBe("out-of-date");
    serverReceives(server, moveChange(changeId("m", 2), STAND_B, 300), "Bo");
    for (const step of server.log) {
      expect(receiveStep(second, step).game).toBe(second);
    }
  });

  it("asks again, rather than giving up, after one whole game that can't be replayed", () => {
    const game = openSharedGame(wholeGameOf(serverWith()));
    const broken = { ...wholeGameOf(serverWith()), step: 3 };

    expect(loadWholeGame(game, broken)).toEqual({
      game: { ...game, wantsWholeGame: true },
      messages: [],
    });
  });

  it("keeps the pending changes that the server hasn't numbered when loading the whole game", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    const numbered = moveChange(changeId("ana", 1), STAND_A, 100);
    const unsent = moveChange(changeId("ana", 2), STAND_B, 300);
    const later = moveChange(changeId("ana", 3), STAND_A, 500);
    tableMakes(ana, numbered);
    tableSends(ana, server);
    tableMakes(ana, unsent);
    const whole = wholeGameOf(server);
    tableMakes(ana, later);
    const laterAnswer = serverReceives(server, later, "Ana");
    ana.game = receiveAnswer(ana.game, later.id, laterAnswer).game;

    const loaded = loadWholeGame({ ...ana.game, wantsWholeGame: true }, whole).game;

    expect(loaded.pending.map(({ change }) => change.id)).toEqual([unsent.id, later.id]);
    expect(loaded.confirmed.seq).toBe(1);
    expect(positionOf(shownState(loaded), STAND_A)).toEqual({ x: 500, y: 0 });
    expect(positionOf(shownState(loaded), STAND_B)).toEqual({ x: 300, y: 0 });
  });

  it("drops a change whose answer arrives after the whole game that holds its step", () => {
    const server = serverWith();
    const ana = openTable(server, "Ana");
    const move = moveUnit(changeId("ana", 1), UNIT_A, 100);
    tableMakes(ana, move);
    const answer = serverReceives(server, move, "Ana");

    const loaded = loadWholeGame({ ...ana.game, wantsWholeGame: true }, wholeGameOf(server)).game;
    const answered = receiveAnswer(loaded, move.id, answer);

    expect(answered.game.pending).toEqual([]);
    expect(answered.messages).toEqual([]);
    expect(positionOf(shownState(answered.game), STAND_A)).toEqual({ x: 0, y: 100 });
  });
});

describe("a shared game's connection", () => {
  it("is connected when opened, disconnected when lost, and connected when back", () => {
    const game = openSharedGame(wholeGameOf(serverWith()));

    expect(game.connection).toBe("connected");
    const lost = connectionLost(game);
    expect(lost.connection).toBe("disconnected");
    expect(connectionLost(lost)).toBe(lost);
    expect(connectionBack(lost).connection).toBe("connected");
    expect(connectionBack(game)).toBe(game);
  });
});

describe("a move at the same time as the result", () => {
  it("[result.live#order] takes Bo's move back, with the message, when the server refuses it as finished", () => {
    const game = openSharedGame(wholeGameOf(serverWith()));
    const move = moveChange(changeId("bo", 1), STAND_A, 0, 300);
    const made = makeChange(game, move);
    if (!made.ok) {
      throw new Error(made.refusal);
    }

    const refused = receiveAnswer(
      made.game,
      move.id,
      answerOf({ type: "refused", refusal: "finished" }),
    );

    expect(refused.game.pending).toEqual([]);
    expect(text(shownState(refused.game))).toBe(text(shownState(game)));
    expect(refused.messages).toEqual([TAKEN_BACK_MESSAGE]);
  });
});
