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
import { handlePose, IDLE_ROTATE } from "#/logic/rotate.ts";
import type { Selection } from "#/logic/selection.ts";
import { formatDistance, type Units } from "#/logic/units.ts";
import {
  IDLE_WHEEL,
  reduceWheel,
  signedAngle,
  type WheelHandle,
  type WheelState,
  wheelHandlePoses,
  wheelTarget,
} from "#/logic/wheel.ts";
import { wheelFeedback } from "#/logic/wheel-feedback.ts";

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

  it("[wheel.handles#stands] targets nothing for a stand selection, which keeps its rotate handle", () => {
    const unit = unitOf("skirmish", ["A", "B"]);
    const game = tableWithUnits({
      unit,
      stands: [standAt("A", ROUND_25, 0), standAt("B", ROUND_25, 100)],
    });

    expect(wheelTarget({ kind: "stands", ids: ["A"] }, game)).toEqual([]);
    const rotate = handlePose(IDLE_ROTATE, { kind: "stand", standId: "A" }, game);
    expect(farthestOff(rotate === null ? [] : [rotate.centre], { x: 0, y: -27.5 })).toBeLessThan(
      0.5,
    );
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
  it("[wheel.handles#stand] puts the handles of a one-stand unit at (±23.1, -23.1)", () => {
    expect(
      farthestOff(
        handleCentres(newGame(), units(NEW_GAME_UNIT_ID)),
        { x: -23.1, y: -23.1 },
        { x: 23.1, y: -23.1 },
      ),
    ).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#regiment] puts the regiment's handles at (-23.1, -73.1) and (73.1, -73.1)", () => {
    expect(
      farthestOff(
        handleCentres(regimentOfSeven(), units(REGIMENT_UNIT_ID)),
        { x: -23.1, y: -73.1 },
        { x: 73.1, y: -73.1 },
      ),
    ).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#group] puts a line's handles at (-23.1, -23.1) and (173.1, -23.1)", () => {
    expect(
      farthestOff(
        handleCentres(line(), units(U1, U2)),
        { x: -23.1, y: -23.1 },
        { x: 173.1, y: -23.1 },
      ),
    ).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.handles#stand] keeps the handles behind a unit facing east", () => {
    const game = tableWith(standAt("A", SQUARE_25, 0, 0, 900));

    expect(
      farthestOff(
        handleCentres(game, units(unitId(0))),
        { x: -23.1, y: 23.1 },
        { x: -23.1, y: -23.1 },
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

function wheelTo(
  game: GameState,
  state: WheelState,
  point: PlanePoint,
  shift = false,
  chosen: Units = "in",
): WheelState {
  return reduceWheel(state, { type: "move", point, shift, units: chosen }, game).state;
}

function turnOf(state: WheelState): number {
  return state.kind === "wheeling" ? state.turn : Number.NaN;
}

function labelOf(game: GameState, state: WheelState, chosen: Units): string {
  const feedback = wheelFeedback(state, game);
  return feedback === null ? "" : formatDistance(feedback.distanceMm, chosen);
}

function placed(state: WheelState) {
  return state.kind === "wheeling"
    ? state.stands.map(({ position, facing }) => ({ ...position, facing }))
    : [];
}

describe("reduceWheel", () => {
  it("[wheel.swing#right] the rear-left handle wheels the rank 900 about its right pivot", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", { x: -23.1, y: -23.1 });
    const state = wheelTo(game, start, { x: 26.9, y: 98.1 });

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

  it("[wheel.swing#left] the rear-right handle wheels the rank -900 about its left pivot", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "right", { x: 73.1, y: -23.1 });
    const state = wheelTo(game, start, { x: 23.1, y: 98.1 });

    expect(state).toMatchObject({ kind: "wheeling", pivot: "left", turn: -900 });
    expect(placed(state)).toEqual([
      { x: 0, y: 25, facing: 2700 },
      { x: 0, y: 50, facing: 2700 },
      { x: 0, y: 75, facing: 2700 },
    ]);
    expect(reduceWheel(state, { type: "release" }, game).command).toEqual({
      type: "units.wheel",
      args: { unitIds: [RANK], pivot: "left", turn: -900 },
    });
  });

  it("[wheel.swing#tenths] rounds the turn to tenths of a degree", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", { x: -23.1, y: -23.1 });

    const state = wheelTo(game, start, { x: 1.8, y: 82.6 });

    expect(state).toMatchObject({ turn: 717 });
    expect(placed(state).map(({ facing }) => facing)).toEqual([717, 717, 717]);
  });

  it("[wheel.swing#group] wheels a line of units as one", () => {
    const game = line();
    const start = pressed(game, [U1, U2], "left", { x: -23.1, y: -23.1 });
    const state = wheelTo(game, start, { x: 126.9, y: 198.1 });

    expect(state).toMatchObject({ pivot: "right", turn: 900 });
    expect(placed(state)).toEqual(
      [175, 150, 125, 75, 50, 25].map((y) => ({ x: 150, y, facing: 900 })),
    );
    expect(reduceWheel(state, { type: "release" }, game).command).toEqual({
      type: "units.wheel",
      args: { unitIds: [U1, U2], pivot: "right", turn: 900 },
    });
  });

  it("[wheel.release#escape] a cancel ends the wheel with no command", () => {
    const game = wheelRank();
    const state = wheelTo(game, pressed(game, [RANK], "left", { x: -23.1, y: -23.1 }), {
      x: 26.9,
      y: 98.1,
    });

    expect(reduceWheel(state, { type: "cancel" }, game)).toEqual({ state: IDLE_WHEEL });
  });

  it("[wheel.release#still] a release without a turn applies nothing", () => {
    const game = newGame();
    const start = pressed(game, [NEW_GAME_UNIT_ID], "left", { x: -23.1, y: -23.1 });

    expect(reduceWheel(start, { type: "release" }, game)).toEqual({ state: IDLE_WHEEL });
  });

  it("[wheel.swing] reads back the turn a wheel stopped by the table edge makes", () => {
    const game = tableWith(standAt("A", SQUARE_25, 902));
    const start = pressed(game, [unitId(0)], "left", { x: 878.9, y: -23.1 });
    const state = wheelTo(game, start, { x: 914.5, y: 62.9 });

    expect(state.kind === "wheeling" ? state.turn : Number.NaN).toBeGreaterThanOrEqual(900);
    expect(state.kind === "wheeling" ? state.turn : Number.NaN).toBeLessThanOrEqual(925);
  });

  it("[wheel.swing#right] ignores presses on no units, and events while idle", () => {
    expect(pressed(newGame(), ["gone"], "left", { x: 0, y: 0 })).toEqual(IDLE_WHEEL);
    expect(wheelTo(newGame(), IDLE_WHEEL, { x: 0, y: 0 })).toEqual(IDLE_WHEEL);
    expect(reduceWheel(IDLE_WHEEL, { type: "release" }, newGame())).toEqual({ state: IDLE_WHEEL });
  });
});

describe("reduceWheel with Shift", () => {
  const press = { x: -23.1, y: -23.1 };

  it('[wheel.snap#inches] snaps a 2.3" wheel to 2.0", facing 388', () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", press);
    const free = wheelTo(game, start, { x: -23.4, y: 47.3 });
    const snapped = wheelTo(game, free, { x: -23.4, y: 47.3 }, true);

    expect(turnOf(free)).toBe(446);
    expect(labelOf(game, free, "in")).toBe('2.3"');
    expect(turnOf(snapped)).toBe(388);
    expect(placed(snapped).map(({ facing }) => facing)).toEqual([388, 388, 388]);
    expect(labelOf(game, snapped, "in")).toBe('2.0"');
  });

  it("[wheel.snap#centimetres] snaps a 66.0 mm wheel to 7.0 cm, facing 535", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", press);
    const state = wheelTo(game, start, { x: -19.5, y: 55.8 }, true, "cm");

    expect(turnOf(state)).toBe(535);
    expect(labelOf(game, state, "cm")).toBe("7.0 cm");
  });

  it('[wheel.snap#back] snaps a wheel back to 2.0" and applies turn -388', () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", press);
    const state = wheelTo(game, start, { x: 7.5, y: -62.2 }, true);

    expect(placed(state).map(({ facing }) => facing)).toEqual([3212, 3212, 3212]);
    expect(labelOf(game, state, "in")).toBe('2.0"');
    expect(reduceWheel(state, { type: "release" }, game)).toEqual({
      state: IDLE_WHEEL,
      command: { type: "units.wheel", args: { unitIds: [RANK], pivot: "right", turn: -388 } },
    });
  });

  it("[wheel.snap#zero] an arc under half an inch turns nothing and applies nothing", () => {
    const game = wheelRank();
    const start = pressed(game, [RANK], "left", press);
    const state = wheelTo(game, start, { x: -27.1, y: -11.2 }, true);

    expect(turnOf(state)).toBe(0);
    expect(placed(state).map(({ facing }) => facing)).toEqual([0, 0, 0]);
    expect(reduceWheel(state, { type: "release" }, game)).toEqual({ state: IDLE_WHEEL });
  });

  it("[wheel.snap#half-turn] a snap past 180° stops at 1800 and reads 7.9 cm", () => {
    const game = newGame();
    const start = pressed(game, [NEW_GAME_UNIT_ID], "left", press);
    const state = wheelTo(game, start, { x: 47.5, y: 48.7 }, true, "cm");

    expect(turnOf(state)).toBe(1800);
    expect(labelOf(game, state, "cm")).toBe("7.9 cm");
  });
});

describe("signedAngle", () => {
  it("[wheel.swing#right] is positive clockwise and negative anticlockwise", () => {
    const pivot = { x: 0, y: 0 };

    expect(signedAngle(pivot, { x: 0, y: 1 }, { x: 1, y: 0 })).toBeCloseTo(90);
    expect(signedAngle(pivot, { x: 0, y: 1 }, { x: -1, y: 0 })).toBeCloseTo(-90);
  });
});
