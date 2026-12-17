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
import {
  IDLE_WHEEL,
  reduceWheel,
  signedAngle,
  type WheelHandle,
  type WheelState,
  wheelHandlePoses,
  wheelTarget,
} from "#/logic/wheel.ts";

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

const RANK = "rank";

/** The rank of `state.wheel-units#right`: 3 files of 25 × 25 mm stands `A`, `B` and `C`. */
function wheelRank(): GameState {
  const unit = unitOf(RANK, ["A", "B", "C"], { type: "close-order", files: 3 });
  const stands = [
    standAt("A", SQUARE_25, 0),
    standAt("B", SQUARE_25, 25),
    standAt("C", SQUARE_25, 50),
  ];
  return tableWithUnits({ unit, stands });
}

function pressed(game: GameState, unitIds: string[], handle: WheelHandle, point: PlanePoint) {
  return reduceWheel(IDLE_WHEEL, { type: "press", unitIds, handle, point }, game).state;
}

function wheelTo(game: GameState, state: WheelState, point: PlanePoint, shift = false): WheelState {
  return reduceWheel(state, { type: "move", point, shift }, game).state;
}

function placed(state: WheelState) {
  return state.kind === "wheeling"
    ? state.stands.map(({ position, facing }) => ({ ...position, facing }))
    : [];
}

describe("reduceWheel", () => {
  it("[wheel.drag#right] the rear-left handle wheels the rank 900 about its right pivot", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", { x: -27.5, y: -27.5 });
    const state = wheelTo(game, start, { x: 22.5, y: 102.5 });

    expect(state).toMatchObject({ kind: "wheeling", pivot: "right", turn: 900 });
    expect(placed(state)).toEqual([
      { x: 50, y: 75, facing: 900 },
      { x: 50, y: 50, facing: 900 },
      { x: 50, y: 25, facing: 900 },
    ]);
    expect(reduceWheel(state, { type: "release" }, game)).toEqual({
      state: IDLE_WHEEL,
      command: { type: "units.wheel", args: { unitIds: [RANK], pivot: "right", turn: 900 } },
    });
  });

  it("[wheel.drag#left] the rear-right handle wheels the rank -900 about its left pivot", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "right", { x: 77.5, y: -27.5 });
    const state = wheelTo(game, start, { x: 27.5, y: 102.5 });

    expect(state).toMatchObject({ kind: "wheeling", pivot: "left", turn: -900 });
    expect(placed(state)).toEqual([
      { x: 0, y: 25, facing: 2700 },
      { x: 0, y: 50, facing: 2700 },
      { x: 0, y: 75, facing: 2700 },
    ]);
  });

  it("[wheel.drag#precision] rounds to tenths, or snaps to 150 with Shift", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", { x: -27.5, y: -27.5 });

    expect(wheelTo(game, start, { x: -27.5, y: 112.5 })).toMatchObject({ turn: 720 });
    expect(wheelTo(game, start, { x: -27.5, y: 112.5 }, true)).toMatchObject({ turn: 750 });
  });

  it("[wheel.drag#group] wheels a line of units as one", () => {
    const game = line();
    const start = pressed(game, [U1, U2], "left", { x: -27.5, y: -27.5 });
    const state = wheelTo(game, start, { x: 122.5, y: 202.5 });

    expect(state).toMatchObject({ pivot: "right", turn: 900 });
    expect(placed(state).map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 150, y: 175 },
      { x: 150, y: 150 },
      { x: 150, y: 125 },
      { x: 150, y: 75 },
      { x: 150, y: 50 },
      { x: 150, y: 25 },
    ]);
  });

  it("[wheel.release#escape] a cancel ends the wheel with no command", () => {
    const game = wheelRank();
    const state = wheelTo(game, pressed(game, [RANK], "left", { x: -27.5, y: -27.5 }), {
      x: 22.5,
      y: 102.5,
    });

    expect(reduceWheel(state, { type: "cancel" }, game)).toEqual({ state: IDLE_WHEEL });
  });

  it("[wheel.release#still] a release without a turn applies nothing", () => {
    const game = newGame();
    const start = pressed(game, [NEW_GAME_UNIT_ID], "left", { x: -27.5, y: -27.5 });

    expect(reduceWheel(start, { type: "release" }, game)).toEqual({ state: IDLE_WHEEL });
  });

  it("[wheel.drag] reads back the turn a wheel stopped by the table edge makes", () => {
    const game = tableWith(standAt("A", SQUARE_25, 902));
    const start = pressed(game, [unitId(0)], "left", { x: 874.5, y: -27.5 });
    const state = wheelTo(game, start, { x: 914.5, y: 112.5 });

    expect(state.kind === "wheeling" ? state.turn : Number.NaN).toBeGreaterThanOrEqual(900);
    expect(state.kind === "wheeling" ? state.turn : Number.NaN).toBeLessThanOrEqual(925);
  });

  it("[wheel.drag#right] ignores presses on no units, and events while idle", () => {
    expect(pressed(newGame(), ["gone"], "left", { x: 0, y: 0 })).toEqual(IDLE_WHEEL);
    expect(wheelTo(newGame(), IDLE_WHEEL, { x: 0, y: 0 })).toEqual(IDLE_WHEEL);
    expect(reduceWheel(IDLE_WHEEL, { type: "release" }, newGame())).toEqual({ state: IDLE_WHEEL });
  });
});

describe("signedAngle", () => {
  it("[wheel.drag#right] is positive clockwise and negative anticlockwise", () => {
    const pivot = { x: 0, y: 0 };

    expect(signedAngle(pivot, { x: 0, y: 1 }, { x: 1, y: 0 })).toBeCloseTo(90);
    expect(signedAngle(pivot, { x: 0, y: 1 }, { x: -1, y: 0 })).toBeCloseTo(-90);
  });
});
