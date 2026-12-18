import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import type { Base } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import { standsOverlap } from "#/model/overlap.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  rejectedCode,
  standAt,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const B = "BBBBBBBBBBBBBBBBBBBBB";
const R = "RRRRRRRRRRRRRRRRRRRRR";
const U1 = "U1XXXXXXXXXXXXXXXXXXX";
const U2 = "U2XXXXXXXXXXXXXXXXXXX";
const U3 = "U3XXXXXXXXXXXXXXXXXXX";
const ROUND_UNIT = "RoundXXXXXXXXXXXXXXXX";
const UNKNOWN = "UnknownXXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };
const CLOSE_ORDER_3 = { type: "close-order", files: 3 } as const;

const U1_STANDS = ["U1A", "U1B", "U1C"].map((id) => id.padEnd(21, "X"));
const U2_STANDS = ["U2A", "U2B", "U2C"].map((id) => id.padEnd(21, "X"));
const U3_STANDS = ["U3A", "U3B", "U3C"].map((id) => id.padEnd(21, "X"));

function turn(unitIds: string[], by: number): Command {
  return { type: "units.turn", args: { unitIds, turn: by } };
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

const u1 = () => ({
  unit: unitOf(U1, U1_STANDS, CLOSE_ORDER_3),
  stands: U1_STANDS.map((id, i) => standAt(id, SQUARE, 25 * i)),
});

const u2 = () => ({
  unit: unitOf(U2, U2_STANDS, CLOSE_ORDER_3),
  stands: U2_STANDS.map((id, i) => standAt(id, SQUARE, 100 + 25 * i)),
});

const sideBySide = () => tableWithUnits(u1(), u2());

describe("state.turn-units", () => {
  it("[state.turn-units#group] turns two units a quarter about their centre", () => {
    const s1 = okState(applyCommand(sideBySide(), turn([U1, U2], 900)));

    expect(placed(s1, U1_STANDS)).toEqual(at(900, [75, 75], [75, 50], [75, 25]));
    expect(placed(s1, U2_STANDS)).toEqual(at(900, [75, -25], [75, -50], [75, -75]));
  });

  it("[state.turn-units#half] swaps the line in place on a half turn", () => {
    const s1 = okState(applyCommand(sideBySide(), turn([U1, U2], 1800)));

    expect(placed(s1, U1_STANDS)).toEqual(at(1800, [150, 0], [125, 0], [100, 0]));
    expect(placed(s1, U2_STANDS)).toEqual(at(1800, [50, 0], [25, 0], [0, 0]));
  });

  it("[state.turn-units#column] turns a column of two ranks left", () => {
    const s0 = tableWithUnits(u1(), {
      unit: unitOf(U3, U3_STANDS, CLOSE_ORDER_3),
      stands: U3_STANDS.map((id, i) => standAt(id, SQUARE, 25 * i, -25)),
    });

    const s1 = okState(applyCommand(s0, turn([U1, U3], -900)));

    expect(placed(s1, U1_STANDS)).toEqual(at(2700, [12.5, -37.5], [12.5, -12.5], [12.5, 12.5]));
    expect(placed(s1, U3_STANDS)).toEqual(at(2700, [37.5, -37.5], [37.5, -12.5], [37.5, 12.5]));
  });

  it("[state.turn-units#contact] stops short of another unit's stand", () => {
    const s0 = tableWithUnits(u1(), u2(), {
      unit: unitOf(ROUND_UNIT, [R]),
      stands: [standAt(R, ROUND, 75, 40)],
    });

    const s1 = okState(applyCommand(s0, turn([U1, U2], 900)));

    const turned = [...U1_STANDS, ...U2_STANDS].map((id) => s1.stands.find((s) => s.id === id));
    const facings = new Set(turned.map((stand) => stand?.facing));
    expect(facings.size).toBe(1);
    const [facing] = facings;
    expect(facing).toBeGreaterThanOrEqual(1);
    expect(facing).toBeLessThanOrEqual(899);
    const round = s1.stands.find((stand) => stand.id === R);
    expect(turned.some((stand) => stand && round && standsOverlap(stand, round))).toBe(false);
  });

  it("[state.turn-units#history] undoes and redoes a turn as one step", () => {
    const store = createGameStore(sideBySide());
    store.dispatch(turn([U1, U2], 900));
    const ids = [...U1_STANDS, ...U2_STANDS];

    store.undo();
    expect(placed(store.getState(), ids)).toEqual(
      at(0, [0, 0], [25, 0], [50, 0], [100, 0], [125, 0], [150, 0]),
    );

    store.redo();
    expect(placed(store.getState(), ids)).toEqual(
      at(900, [75, 75], [75, 50], [75, 25], [75, -25], [75, -50], [75, -75]),
    );
  });
});

describe("state.turn-units-errors", () => {
  it("[state.turn-units-errors#codes] rejects invalid turns, changing nothing", () => {
    const game = newGame();
    const s0: GameState = {
      ...game,
      stands: [...game.stands, standAt(B, SQUARE, 200, 0, 900)],
      units: [...game.units, unitOf(U2, [B])],
    };
    const copy = structuredClone(s0);

    const codes = [
      turn([UNKNOWN], 100),
      turn([], 100),
      turn([NEW_GAME_UNIT_ID, NEW_GAME_UNIT_ID], 100),
      turn([NEW_GAME_UNIT_ID], 1801),
      turn([NEW_GAME_UNIT_ID], 12.5),
      turn([NEW_GAME_UNIT_ID, U2], 100),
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
