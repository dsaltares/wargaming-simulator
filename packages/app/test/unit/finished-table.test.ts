import type { Command } from "@wargaming/core/commands/command.ts";
import { readGameFile } from "@wargaming/core/game-file.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import {
  changeId,
  moveChange,
  moveCommand,
  STAND_A,
  STAND_B,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  connectionMessage,
  OUT_OF_DATE_MESSAGE,
  RECONNECTING_MESSAGE,
} from "#/logic/connection-message.ts";
import {
  canChangeGame,
  connectionLost,
  makeChange,
  openSharedGame,
  receiveAnswer,
  receiveResult,
  resultMessage,
  type SharedGame,
  TAKEN_BACK_MESSAGE,
} from "#/logic/shared-game.ts";
import type { DiceCommand } from "#/renderer/applied-store.ts";
import { createAppStore } from "#/shell/app-store.ts";
import type { GameFiles } from "#/shell/file-io.ts";
import { saveGame } from "#/shell/game-actions.ts";
import {
  CANNOT_CHANGE_MESSAGE,
  openSharedStore,
  type ResultChange,
  type SharedStore,
} from "#/shell/shared-store.ts";
import { simulatedServer, wholeGameOf } from "#test/fixtures/shared-server.ts";
import {
  type FakeConnection,
  settle,
  type TableServer,
  tableServer,
} from "#test/fixtures/table-server.ts";

const FINISHED_AT = "2027-01-02T10:00:00.000Z";

const BO_WON: GameResult = {
  outcome: "won",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: true, conceded: false },
  ],
  finishedBy: "Ana",
  finishedAt: FINISHED_AT,
};

const DRAW: GameResult = {
  outcome: "drawn",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: false, conceded: false },
  ],
  finishedBy: "Ana",
  finishedAt: FINISHED_AT,
};

const FINISHED_LINE =
  "This game is finished (Bo won). You can look around, but not change the table.";

type Player = {
  store: SharedStore;
  connection: FakeConnection;
  messages: string[];
  results: ResultChange[];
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
  const player: Player = { store, connection, messages: [], results: [] };
  store.onMessage((message) => player.messages.push(message));
  store.onResult((change) => player.results.push(change));
  return player;
}

async function pass(table: TableServer, ms = 0): Promise<void> {
  await settle();
  table.clock.advance(ms);
  await settle();
}

function at({ store }: Player, standId: EntityId) {
  return store.getState().stands.find(({ id }) => id === standId)?.position;
}

function dispatched(player: Player, command: Command): void {
  const result = player.store.dispatch(command);
  if (!result.ok) {
    throw new Error(`expected the command to apply, got ${result.error.code}`);
  }
}

/** A table whose stand A Bo moved to (100, 0), finished by Ana with "Bo won"; Ana opens it. */
async function finishedTable(): Promise<{ table: TableServer; ana: Player; bo: Player }> {
  const table = tableServer(threeStands());
  const bo = await sit(table, "Bo");
  dispatched(bo, moveCommand(STAND_A, 100));
  await pass(table);
  table.changeResult(BO_WON, "Ana");
  const ana = await sit(table, "Ana");
  return { table, ana, bo };
}

function made(game: SharedGame, change: Parameters<typeof makeChange>[1]): SharedGame {
  const result = makeChange(game, change);
  if (!result.ok) {
    throw new Error(result.refusal);
  }
  return result.game;
}

describe("the line of a finished game's table", () => {
  it("[result.table#view-only] reads that the game is finished while connected, after Reconnecting… and out of date", () => {
    expect(connectionMessage("connected", BO_WON)).toEqual({
      text: FINISHED_LINE,
      reload: false,
    });
    expect(connectionMessage("disconnected", BO_WON)?.text).toBe(RECONNECTING_MESSAGE);
    expect(connectionMessage("out-of-date", BO_WON)?.text).toBe(OUT_OF_DATE_MESSAGE);
    expect(connectionMessage("connected", null)).toBeNull();
  });
});

describe("a finished game's shared game", () => {
  it("[result.table#view-only] can't be changed while it has a result, and can again once reopened", () => {
    const game = openSharedGame(wholeGameOf(simulatedServer(threeStands())));
    expect(canChangeGame(game)).toBe(true);

    const finished = receiveResult(game, BO_WON).game;
    expect(canChangeGame(finished)).toBe(false);
    expect(canChangeGame(connectionLost(game))).toBe(false);
    expect(canChangeGame(receiveResult(finished, null).game)).toBe(true);
  });

  it("[result.live#finish] takes back the changes not yet numbered with the message once, and keeps the numbered ones", () => {
    const game = openSharedGame(wholeGameOf(simulatedServer(threeStands())));
    const first = moveChange(changeId("bo", 1), STAND_A, 100, 0);
    const second = moveChange(changeId("bo", 2), STAND_B, 300, 0);
    const third = moveChange(changeId("bo", 3), STAND_B, 400, 0);
    const numbered = receiveAnswer(made(game, first), first.id, { accepted: true, seq: 1 }).game;
    const pending = made(made(numbered, second), third);

    const update = receiveResult(pending, DRAW);

    expect(update.game.result).toEqual(DRAW);
    expect(update.game.pending.map(({ change }) => change.id)).toEqual([first.id]);
    expect(update.messages).toEqual([TAKEN_BACK_MESSAGE]);
    expect(receiveResult(receiveResult(game, DRAW).game, null).messages).toEqual([]);
  });
});

describe("the message about a result", () => {
  it("[result.live#finish] names who finished or reopened the game, to the other players only", () => {
    expect(resultMessage(DRAW, "Ana", "Bo")).toBe("Ana finished the game: Draw");
    expect(resultMessage(BO_WON, "Ana", "Bo")).toBe("Ana finished the game: Bo won");
    expect(resultMessage(null, "Ana", "Bo")).toBe("Ana reopened the game");
    expect(resultMessage(DRAW, "Ana", "Ana")).toBeUndefined();
    expect(resultMessage(null, "Ana", "Ana")).toBeUndefined();
    expect(resultMessage(DRAW, null, "Bo")).toBeUndefined();
  });
});

describe("a finished game's shared store", () => {
  it("[result.table#view-only] opens as it was left, and moves, Delete, undo, redo, the players and rolls change nothing", async () => {
    const { table, ana } = await finishedTable();
    const shown = hashState(ana.store.getState());

    expect(ana.store.getResult()).toEqual(BO_WON);
    expect(connectionMessage(ana.store.getConnection(), ana.store.getResult())?.text).toBe(
      FINISHED_LINE,
    );
    expect(at(ana, STAND_A)).toEqual({ x: 100, y: 0 });
    expect(ana.store.canChange()).toBe(false);
    const moved = ana.store.dispatch(moveCommand(STAND_A, 300));
    const deleted = ana.store.dispatch({ type: "stands.remove", args: { standIds: [STAND_A] } });
    expect([moved.ok, deleted.ok]).toEqual([false, false]);
    expect(ana.store.undo()).toBe(false);
    expect(ana.store.redo()).toBe(false);
    const players = playersOf(ana.store.getState());
    ana.store.savePlayers({ shown: players, players: { players: [] }, imports: [] });
    ana.store.roll({ dice: ["d6"], target: 4 });
    await pass(table);

    expect(hashState(ana.store.getState())).toBe(shown);
    expect(ana.store.isRolling()).toBe(false);
    expect(ana.connection.sends).toEqual([]);
    expect(table.server.log).toHaveLength(1);
    expect(ana.messages.every((message) => message === CANNOT_CHANGE_MESSAGE)).toBe(true);
    expect(ana.results).toEqual([]);
  });

  it("[result.table] opening or reconnecting to a finished game shows it finished, with no message", async () => {
    const { table, ana } = await finishedTable();
    const heard: ResultChange[] = [];
    ana.store.onResult((change) => heard.push(change));

    ana.connection.drop();
    await pass(table, 500);

    expect(ana.store.getConnection()).toBe("connected");
    expect(heard).toEqual([{ result: BO_WON, by: null }]);
    expect(resultMessage(BO_WON, null, "Ana")).toBeUndefined();
    expect(ana.messages).toEqual([]);
  });

  it("[result.table] saves a copy that /play loads with the same state", async () => {
    const { ana } = await finishedTable();
    const downloads: string[] = [];
    const files: GameFiles = {
      download: (saved) => downloads.push(saved),
      pick: () => Promise.resolve(null),
      now: () => new Date(2027, 0, 2),
    };

    saveGame(ana.store, files);

    const read = readGameFile(downloads[0] ?? "");
    if (!read.ok) {
      throw new Error(`expected the copy to load, got ${read.error.code}`);
    }
    const solo = createAppStore(read.replayed.history.initial);
    solo.load(read.replayed);
    expect(solo.getState()).toEqual(ana.store.getState());
    expect(solo.getHistory().step).toBe(1);
  });

  it("[result.live#finish] Bo's unanswered move is taken back once and not sent again; reopened, he can move again", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    table.answerDelay = 100;
    let cannotChange = 0;
    bo.store.subscribe(() => {
      cannotChange += bo.store.canChange() ? 0 : 1;
    });

    dispatched(bo, moveCommand(STAND_A, 300));
    table.changeResult(DRAW, "Ana");
    await pass(table, 100);
    await pass(table, 10_000);

    expect(at(bo, STAND_A)).toEqual({ x: 0, y: 0 });
    expect(bo.messages).toEqual([TAKEN_BACK_MESSAGE]);
    expect(table.received).toHaveLength(1);
    expect(table.server.log).toEqual([]);
    expect(cannotChange).toBeGreaterThan(0);
    expect(bo.results).toEqual([{ result: DRAW, by: "Ana" }]);
    expect(ana.store.getResult()).toEqual(DRAW);

    table.changeResult(null, "Ana");
    dispatched(bo, moveCommand(STAND_A, 200));
    await pass(table, 100);

    expect(bo.results.at(-1)).toEqual({ result: null, by: "Ana" });
    expect(bo.store.canChange()).toBe(true);
    expect(table.server.log).toHaveLength(1);
    expect(at(ana, STAND_A)).toEqual(at(bo, STAND_A));
    expect(at(ana, STAND_A)).not.toEqual({ x: 0, y: 0 });
  });

  it("[result.live] a roll on its way when the game is finished rolls no dice and leaves nothing waiting", async () => {
    const table = tableServer(threeStands());
    const bo = await sit(table, "Bo");
    table.answerDelay = 100;
    const rolled: DiceCommand[] = [];

    bo.store.roll({ dice: ["d6"], target: 4 }, (command) => rolled.push(command));
    table.changeResult(DRAW, "Ana");
    await pass(table, 100);

    expect(bo.store.isRolling()).toBe(false);
    expect(rolled).toEqual([]);
    expect(bo.store.getState().rolls).toEqual([]);
    expect(table.server.log).toEqual([]);
  });

  it("[result.live#away] Bo's move that the server never received is taken back when his connection comes back to a finished game", async () => {
    const table = tableServer(threeStands());
    await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const before: GameState = bo.store.getState();
    table.answerDelay = 100;

    dispatched(bo, moveCommand(STAND_A, 300));
    bo.connection.reachable = false;
    bo.connection.drop();
    await pass(table, 100);
    expect(table.received).toEqual([]);
    table.changeResult(DRAW, "Ana");
    bo.connection.reachable = true;
    await pass(table, 10_000);

    expect(bo.store.getConnection()).toBe("connected");
    expect(bo.store.getResult()).toEqual(DRAW);
    expect(connectionMessage(bo.store.getConnection(), bo.store.getResult())?.text).toBe(
      "This game is finished (Draw). You can look around, but not change the table.",
    );
    expect(hashState(bo.store.getState())).toBe(hashState(before));
    expect(bo.messages).toEqual([TAKEN_BACK_MESSAGE]);
    expect(table.server.log).toEqual([]);
  });
});
