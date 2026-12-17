import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import type { Base } from "#/model/base.ts";
import { isOnTable } from "#/model/clamp.ts";
import type { GameState } from "#/model/game-state.ts";
import type { WheelPivot } from "#/model/wheel.ts";
import {
  NEW_GAME_STAND_ID,
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  rejectedCode,
  standAt,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const RANK = "RankXXXXXXXXXXXXXXXXX";
const U1 = "U1XXXXXXXXXXXXXXXXXXX";
const U2 = "U2XXXXXXXXXXXXXXXXXXX";
const UNKNOWN = "UnknownXXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };
const CLOSE_ORDER_3 = { type: "close-order", files: 3 } as const;

function wheel(unitIds: string[], pivot: WheelPivot, turn: number): Command {
  return { type: "units.wheel", args: { unitIds, pivot, turn } };
}

function placed(state: GameState, ids: readonly string[]) {
  return ids.map((id) => {
    const stand = state.stands.find((candidate) => candidate.id === id);
    if (stand === undefined) {
      throw new Error(`missing stand ${id}`);
    }
    return { position: stand.position, facing: stand.facing };
  });
}

function at(facing: number, ...points: [number, number][]) {
  return points.map(([x, y]) => ({ position: { x, y }, facing }));
}

const rank = () =>
  tableWithUnits({
    unit: unitOf(RANK, [A, B, C], CLOSE_ORDER_3),
    stands: [standAt(A, SQUARE, 0), standAt(B, SQUARE, 25), standAt(C, SQUARE, 50)],
  });

const U1_STANDS = ["U1A", "U1B", "U1C"].map((id) => id.padEnd(21, "X"));
const U2_STANDS = ["U2A", "U2B", "U2C"].map((id) => id.padEnd(21, "X"));

const sideBySide = () =>
  tableWithUnits(
    {
      unit: unitOf(U1, U1_STANDS, CLOSE_ORDER_3),
      stands: U1_STANDS.map((id, i) => standAt(id, SQUARE, 25 * i)),
    },
    {
      unit: unitOf(U2, U2_STANDS, CLOSE_ORDER_3),
      stands: U2_STANDS.map((id, i) => standAt(id, SQUARE, 100 + 25 * i)),
    },
  );

describe("state.wheel-units", () => {
  it("[state.wheel-units#right] wheels the rank about its right front corner", () => {
    const s1 = okState(applyCommand(rank(), wheel([RANK], "right", 900)));

    expect(placed(s1, [A, B, C])).toEqual(at(900, [50, 75], [50, 50], [50, 25]));
  });

  it("[state.wheel-units#left] wheels the rank back about its left front corner", () => {
    const s1 = okState(applyCommand(rank(), wheel([RANK], "left", -900)));

    expect(placed(s1, [A, B, C])).toEqual(at(2700, [0, 25], [0, 50], [0, 75]));
  });

  it("[state.wheel-units#skirmish] wheels a skirmish unit as one", () => {
    const s0 = tableWithUnits({
      unit: unitOf(RANK, [A, B]),
      stands: [standAt(A, ROUND, 0), standAt(B, ROUND, 100)],
    });

    const s1 = okState(applyCommand(s0, wheel([RANK], "left", 900)));

    expect(placed(s1, [A, B])).toEqual(at(900, [-25, 0], [-25, -100]));
  });

  it("[state.wheel-units#group] wheels two units as one line", () => {
    const s1 = okState(applyCommand(sideBySide(), wheel([U1, U2], "right", 900)));

    expect(placed(s1, U1_STANDS)).toEqual(at(900, [150, 175], [150, 150], [150, 125]));
    expect(placed(s1, U2_STANDS)).toEqual(at(900, [150, 75], [150, 50], [150, 25]));
  });

  it("[state.wheel-units#edge] stops the wheel at the table edge", () => {
    const s0 = okState(
      applyCommand(newGame(), {
        type: "stand.move",
        args: { standId: NEW_GAME_STAND_ID, to: { x: 902, y: 0 } },
      }),
    );

    const s1 = okState(applyCommand(s0, wheel([NEW_GAME_UNIT_ID], "right", 1350)));

    const [stand] = s1.stands;
    expect(stand?.facing).toBeGreaterThanOrEqual(900);
    expect(stand?.facing).toBeLessThanOrEqual(925);
    expect(stand && isOnTable(s1.table, stand)).toBe(true);
  });

  it("[state.wheel-units#history] undoes and redoes a wheel as one step", () => {
    const store = createGameStore(rank());
    store.dispatch(wheel([RANK], "right", 900));

    store.undo();
    expect(placed(store.getState(), [A, B, C])).toEqual(at(0, [0, 0], [25, 0], [50, 0]));

    store.redo();
    expect(placed(store.getState(), [A, B, C])).toEqual(at(900, [50, 75], [50, 50], [50, 25]));
  });
});

describe("state.wheel-errors", () => {
  it("[state.wheel-errors#codes] rejects invalid wheels, changing nothing", () => {
    const game = newGame();
    const s0: GameState = {
      ...game,
      stands: [...game.stands, standAt(B, SQUARE, 200, 0, 900)],
      units: [...game.units, unitOf(U2, [B])],
    };
    const copy = structuredClone(s0);

    const codes = [
      wheel([UNKNOWN], "left", 100),
      wheel([], "left", 100),
      wheel([NEW_GAME_UNIT_ID, NEW_GAME_UNIT_ID], "left", 100),
      wheel([NEW_GAME_UNIT_ID], "left", 1801),
      wheel([NEW_GAME_UNIT_ID], "left", 12.5),
      wheel([NEW_GAME_UNIT_ID, U2], "left", 100),
    ].map((command) => rejectedCode(s0, command));

    expect(codes).toEqual([
      "unit-not-found",
      "invalid-unit-list",
      "invalid-unit-list",
      "invalid-turn",
      "invalid-turn",
      "facings-differ",
    ]);
    expect(s0).toEqual(copy);
  });
});
