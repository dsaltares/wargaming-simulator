import { describe, expect, it } from "vitest";
import { encodeJson } from "#/codec.ts";
import { createGameStore, type GameStore } from "#/game-store.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import type { Change, ChangeId } from "#/shared/change.ts";
import {
  applyChange,
  countingEntries,
  historyFrom,
  type SharedHistory,
  sharedState,
  startSharedHistory,
} from "#/shared/shared-history.ts";
import { pick, seededRandom } from "./seeded-random.ts";
import {
  changeId,
  moveChange,
  moveCommand,
  okHistory,
  playersChange,
  positionOf,
  redoChange,
  redoOf,
  STAND_A,
  STAND_B,
  STAND_C,
  threeStands,
  undoChange,
  undoOf,
} from "./shared-fixtures.ts";

const ANA_MOVE = moveChange(changeId("ana", 1), STAND_A, 0, 300);
const BO_MOVE = moveChange(changeId("bo", 1), STAND_B, 200, 300);

/** What a browser shows: its confirmed history with its unanswered changes on top. */
function shown(confirmed: SharedHistory, pending: readonly Change[]): SharedHistory {
  return pending.reduce((history, change) => {
    const result = applyChange(history, change);
    return result.ok ? result.history : history;
  }, confirmed);
}

function applyAll(history: SharedHistory, changes: readonly Change[]): SharedHistory {
  return changes.reduce((next, change) => okHistory(applyChange(next, change)), history);
}

function textOf(history: SharedHistory): string {
  return encodeJson(GameStateSchema, sharedState(history));
}

describe("online.order", () => {
  it.each([
    ["Ana's first", [ANA_MOVE, BO_MOVE]],
    ["Bo's first", [BO_MOVE, ANA_MOVE]],
  ])(
    "[online.order#both] numbers both moves, %s, and both tables end with the same text",
    (_, arrived) => {
      const base = startSharedHistory(threeStands());
      const anaShows = shown(base, [ANA_MOVE]);
      const boShows = shown(base, [BO_MOVE]);
      expect(textOf(anaShows)).not.toBe(textOf(boShows));

      const afterFirst = okHistory(applyChange(base, arrived[0] ?? ANA_MOVE));
      const server = okHistory(applyChange(afterFirst, arrived[1] ?? BO_MOVE));

      expect([afterFirst.seq, server.seq]).toEqual([1, 2]);
      const confirmedOnBoth = applyAll(base, arrived);
      expect(textOf(confirmedOnBoth)).toBe(textOf(server));
      expect(positionOf(server, STAND_A)).toEqual({ x: 0, y: 300 });
      expect(positionOf(server, STAND_B)).toEqual({ x: 200, y: 300 });
    },
  );

  it("numbers each accepted change one after the last, and a refused one not at all", () => {
    const moved = okHistory(applyChange(startSharedHistory(threeStands(), 7), ANA_MOVE));
    const refused = applyChange(moved, moveChange(changeId("ana", 2), "N".padEnd(21, "n"), 0));
    const undone = okHistory(applyChange(moved, undoChange(changeId("ana", 3), ANA_MOVE.id)));
    const redone = okHistory(applyChange(undone, redoChange(changeId("ana", 4), ANA_MOVE.id)));

    expect(refused).toEqual({ ok: false, refusal: "stand-not-found" });
    expect([moved.seq, undone.seq, redone.seq]).toEqual([8, 9, 10]);
  });
});

describe("refusals", () => {
  const moved = applyAll(startSharedHistory(threeStands()), [ANA_MOVE, BO_MOVE]);
  const undone = applyAll(moved, [undoChange(changeId("bo", 2), BO_MOVE.id)]);
  const allUndone = applyAll(undone, [undoChange(changeId("ana", 2), ANA_MOVE.id)]);
  const renamed = threeStands();
  const players = [
    { seat: 1, name: "Ann", colour: "red" },
    { seat: 2, name: "Player 2", colour: "blue" },
  ] as const;
  const cases: [string, SharedHistory, Change, string][] = [
    [
      "a failing command",
      moved,
      moveChange(changeId("x", 1), "N".padEnd(21, "n"), 0),
      "stand-not-found",
    ],
    [
      "an undo of a command that isn't last",
      moved,
      undoChange(changeId("x", 2), ANA_MOVE.id),
      "not-current",
    ],
    [
      "an undo of the command just undone",
      undone,
      undoChange(changeId("x", 3), BO_MOVE.id),
      "already-done",
    ],
    [
      "a redo of a command that isn't next",
      allUndone,
      redoChange(changeId("x", 4), BO_MOVE.id),
      "not-current",
    ],
    [
      "a redo of the command just redone",
      moved,
      redoChange(changeId("x", 5), BO_MOVE.id),
      "already-done",
    ],
    [
      "a redo with nothing to redo",
      moved,
      redoChange(changeId("x", 6), changeId("y", 1)),
      "not-current",
    ],
    [
      "a players.set over other players",
      applyAll(moved, [playersChange(changeId("x", 7), renamed, [...players])]),
      playersChange(changeId("x", 8), renamed, [...players]),
      "players-changed",
    ],
    [
      "a players.set without the players it replaces",
      moved,
      {
        id: changeId("x", 9),
        type: "command",
        command: { type: "players.set", args: { players: [...players] } },
      },
      "players-changed",
    ],
  ];

  it.each(cases)(
    "refuses %s and leaves the history it was given unchanged",
    (_, history, change, refusal) => {
      const before = structuredClone(history);

      const result = applyChange(history, change);

      expect(result).toEqual({ ok: false, refusal });
      expect(history).toEqual(before);
    },
  );
});

describe("online.undo", () => {
  const twoMoves = () => applyAll(startSharedHistory(threeStands()), [ANA_MOVE, BO_MOVE]);

  it("undoes another player's command, and redoes it", () => {
    const undone = okHistory(applyChange(twoMoves(), undoChange(changeId("ana", 2), BO_MOVE.id)));
    const redone = okHistory(applyChange(undone, redoChange(changeId("bo", 2), BO_MOVE.id)));

    expect(positionOf(undone, STAND_B)).toEqual({ x: 200, y: 0 });
    expect(positionOf(redone, STAND_B)).toEqual({ x: 200, y: 300 });
  });

  it("undoes only the last command when two players undo it at once", () => {
    const history = twoMoves();
    const undone = okHistory(applyChange(history, undoOf(history, changeId("ana", 2)) ?? ANA_MOVE));

    const second = applyChange(undone, undoOf(history, changeId("bo", 2)) ?? BO_MOVE);

    expect(second).toEqual({ ok: false, refusal: "already-done" });
    expect(positionOf(undone, STAND_A)).toEqual({ x: 0, y: 300 });
  });

  it("refuses an undo overtaken by another command", () => {
    const history = okHistory(applyChange(startSharedHistory(threeStands()), ANA_MOVE));
    const undo = undoOf(history, changeId("ana", 2)) ?? ANA_MOVE;
    const moved = okHistory(applyChange(history, BO_MOVE));

    expect(applyChange(moved, undo)).toEqual({ ok: false, refusal: "not-current" });
  });

  it("drops the undone commands when a new one is applied", () => {
    const undone = applyAll(twoMoves(), [undoChange(changeId("bo", 2), BO_MOVE.id)]);
    const branched = okHistory(
      applyChange(undone, moveChange(changeId("ana", 2), STAND_C, 400, 300)),
    );

    expect(branched.entries.map(({ id }) => id)).toEqual([ANA_MOVE.id, changeId("ana", 2)]);
    expect(applyChange(branched, redoChange(changeId("bo", 3), BO_MOVE.id))).toEqual({
      ok: false,
      refusal: "not-current",
    });
  });

  it.each([1, 2, 3, 4, 5])("gives the same history as a solo game, for seed %i", (seed) => {
    const random = seededRandom(seed);
    const store = createGameStore(threeStands());
    let shared = startSharedHistory(threeStands());
    for (let index = 0; index < 200; index++) {
      shared = soloAndShared(random, store, shared, changeId("s", index));
      expect(shared.entries.map(({ command }) => command)).toEqual(store.getHistory().commands);
      expect(shared.step).toBe(store.getHistory().step);
      expect(sharedState(shared)).toEqual(store.getState());
    }
  });
});

/** Applies one random undo, redo or move to both the solo store and the shared history. */
function soloAndShared(
  random: () => number,
  store: GameStore,
  shared: SharedHistory,
  id: ChangeId,
): SharedHistory {
  const choice = pick(random, 4);
  if (choice === 0) {
    store.undo();
    return appliedOrSame(shared, undoOf(shared, id));
  }
  if (choice === 1) {
    store.redo();
    return appliedOrSame(shared, redoOf(shared, id));
  }
  const standId = [STAND_A, STAND_B, STAND_C][pick(random, 3)] ?? STAND_A;
  const command = moveCommand(standId, pick(random, 1600) - 800, pick(random, 1000) - 500);
  const result = applyChange(shared, { id, type: "command", command });
  if (result.ok !== store.dispatch(command).ok) {
    throw new Error(`the solo and the shared history disagree at step ${shared.seq}`);
  }
  return result.ok ? result.history : shared;
}

function appliedOrSame(shared: SharedHistory, change: Change | undefined): SharedHistory {
  return change === undefined ? shared : okHistory(applyChange(shared, change));
}

describe("online.players", () => {
  const renameFirst = [
    { seat: 1, name: "Ann", colour: "red" },
    { seat: 2, name: "Player 2", colour: "blue" },
  ] as const;
  const renameSecond = [
    { seat: 1, name: "Player 1", colour: "red" },
    { seat: 2, name: "Bob", colour: "blue" },
  ] as const;

  it("refuses the second of two players.set begun on the same players", () => {
    const history = startSharedHistory(threeStands());
    const opened = sharedState(history);
    const anaSaved = okHistory(
      applyChange(history, playersChange(changeId("ana", 1), opened, [...renameFirst])),
    );

    const boSaves = applyChange(
      anaSaved,
      playersChange(changeId("bo", 1), opened, [...renameSecond]),
    );

    expect(boSaves).toEqual({ ok: false, refusal: "players-changed" });
    expect(sharedState(anaSaved).players).toEqual(renameFirst);
  });

  it("accepts a players.set after another kind of change", () => {
    const history = startSharedHistory(threeStands());
    const opened = sharedState(history);
    const moved = okHistory(applyChange(history, ANA_MOVE));

    const saved = okHistory(
      applyChange(moved, playersChange(changeId("bo", 1), opened, [...renameSecond])),
    );

    expect(sharedState(saved).players).toEqual(renameSecond);
  });
});

describe("a log of accepted changes", () => {
  const log: Change[] = [
    ANA_MOVE,
    BO_MOVE,
    undoChange(changeId("ana", 2), BO_MOVE.id),
    undoChange(changeId("ana", 3), ANA_MOVE.id),
    redoChange(changeId("bo", 2), ANA_MOVE.id),
    moveChange(changeId("bo", 3), STAND_C, 400, 300),
    undoChange(changeId("bo", 4), changeId("bo", 3)),
  ];

  it("says which commands count and where the history stands", () => {
    const applied = applyAll(startSharedHistory(threeStands()), log);

    const counting = countingEntries(log);

    expect(counting).toEqual({ entries: applied.entries, step: applied.step });
    expect(
      countingEntries([
        undoChange(changeId("x", 1), ANA_MOVE.id),
        redoChange(changeId("x", 2), ANA_MOVE.id),
      ]),
    ).toEqual({ entries: [], step: 0 });
  });

  it("replays the commands that count into the same history", () => {
    const applied = applyAll(startSharedHistory(threeStands(), 3), log);

    const replayed = okHistory(
      historyFrom({ base: threeStands(), ...countingEntries(log), seq: applied.seq }),
    );

    expect(replayed).toEqual(applied);
    expect(replayed.seq).toBe(10);
  });

  it("refuses a replay whose command fails, and throws on a step out of range", () => {
    const entries = [{ id: changeId("x", 1), command: moveCommand("N".padEnd(21, "n"), 0) }];

    expect(historyFrom({ base: threeStands(), entries, step: 1, seq: 1 })).toEqual({
      ok: false,
      refusal: "stand-not-found",
    });
    expect(() => historyFrom({ base: threeStands(), entries: [], step: 1, seq: 1 })).toThrow(
      "Step 1 is outside the 0 commands that count",
    );
  });

  it("has no state for a step past the end", () => {
    expect(() => sharedState({ ...startSharedHistory(threeStands()), step: 1 })).toThrow(
      "No state for step 1",
    );
  });
});
