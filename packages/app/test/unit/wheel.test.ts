import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitId,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import type { Selection } from "#/logic/selection.ts";
import { wheelHandlePoses, wheelTarget } from "#/logic/wheel.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };
const U1 = "U1";
const U2 = "U2";

function units(...ids: string[]): Selection {
  return { kind: "units", ids };
}

/** The units `U1` and `U2` of `state.wheel-frame#group`. */
function line(): GameState {
  const files = { type: "close-order", files: 3 } as const;
  const rank = (id: string, x: number) =>
    [0, 25, 50].map((dx, index) => standAt(`${id}-${index}`, SQUARE_25, x + dx));
  return tableWithUnits(
    { unit: unitOf(U1, ["U1-0", "U1-1", "U1-2"], files), stands: rank(U1, 0) },
    { unit: unitOf(U2, ["U2-0", "U2-1", "U2-2"], files), stands: rank(U2, 100) },
  );
}

function handleCentres(game: GameState, selection: Selection): PlanePoint[] {
  return wheelHandlePoses(game, wheelTarget(selection, game)).map(({ centre }) => centre);
}

/** The farthest any point is from the one expected in its place, in mm; infinite if counts differ. */
function farthestOff(points: PlanePoint[], ...expected: PlanePoint[]): number {
  if (points.length !== expected.length) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.max(
    ...expected.map(({ x, y }, index) => {
      const point = points[index] ?? { x: Number.NaN, y: Number.NaN };
      return Math.hypot(point.x - x, point.y - y);
    }),
  );
}

describe("wheelTarget", () => {
  it("[wheel.handles#stand] targets the one selected unit", () => {
    expect(wheelTarget(units(NEW_GAME_UNIT_ID), newGame())).toEqual([NEW_GAME_UNIT_ID]);
  });

  it("[wheel.handles#group] targets two units facing the same way", () => {
    expect(wheelTarget(units(U1, U2), line())).toEqual([U1, U2]);
  });

  it("[wheel.handles#mixed] targets nothing for units facing different ways", () => {
    const game = tableWith(standAt("A", SQUARE_25, 0), standAt("B", SQUARE_25, -200, 0, 900));

    expect(wheelTarget(units(unitId(0), unitId(1)), game)).toEqual([]);
  });

  it("[wheel.handles#stands] targets nothing for a stand selection", () => {
    const unit = unitOf("skirmish", ["A", "B"]);
    const game = tableWithUnits({
      unit,
      stands: [standAt("A", ROUND_25, 0), standAt("B", ROUND_25, 100)],
    });

    expect(wheelTarget({ kind: "stands", ids: ["A"] }, game)).toEqual([]);
  });

  it("[wheel.handles#stand] targets nothing with nothing selected or a unit that is gone", () => {
    expect(wheelTarget(units(), newGame())).toEqual([]);
    expect(wheelTarget(units("gone"), newGame())).toEqual([]);
    const empty = { ...newGame(), units: [unitOf("empty", [])] };
    expect(wheelTarget(units("empty"), empty)).toEqual([]);
    expect(wheelHandlePoses(newGame(), [])).toEqual([]);
  });
});

describe("wheelHandlePoses", () => {
  it("[wheel.handles#stand] puts the handles of a one-stand unit at (±27.5, -27.5)", () => {
    expect(
      farthestOff(
        handleCentres(newGame(), units(NEW_GAME_UNIT_ID)),
        { x: -27.5, y: -27.5 },
        { x: 27.5, y: -27.5 },
      ),
    ).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#regiment] puts the regiment's handles at (-27.5, -77.5) and (77.5, -77.5)", () => {
    expect(
      farthestOff(
        handleCentres(regimentOfSeven(), units(REGIMENT_UNIT_ID)),
        { x: -27.5, y: -77.5 },
        { x: 77.5, y: -77.5 },
      ),
    ).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#group] puts a line's handles at (-27.5, -27.5) and (177.5, -27.5)", () => {
    expect(
      farthestOff(
        handleCentres(line(), units(U1, U2)),
        { x: -27.5, y: -27.5 },
        { x: 177.5, y: -27.5 },
      ),
    ).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#stand] keeps the handles behind a unit facing east", () => {
    const game = tableWith(standAt("A", SQUARE_25, 0, 0, 900));

    expect(
      farthestOff(
        handleCentres(game, units(unitId(0))),
        { x: -27.5, y: 27.5 },
        { x: -27.5, y: -27.5 },
      ),
    ).toBeLessThanOrEqual(0.5);
  });
});
