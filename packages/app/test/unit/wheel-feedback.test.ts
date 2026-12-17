import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import {
  standAt,
  tableWith,
  tableWithUnits,
  unitId,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { formatDistance } from "#/logic/units.ts";
import { IDLE_WHEEL, reduceWheel, type WheelHandle, type WheelState } from "#/logic/wheel.ts";
import {
  turnedAbout,
  type WheelFeedback,
  wheelArc,
  wheelDistance,
  wheelFeedback,
} from "#/logic/wheel-feedback.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const RANK = "rank";
const U1 = "U1";
const U2 = "U2";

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

function wheeled(
  game: GameState,
  unitIds: string[],
  handle: WheelHandle,
  press: PlanePoint,
  to: PlanePoint,
): WheelState {
  const start = reduceWheel(IDLE_WHEEL, { type: "press", unitIds, handle, point: press }, game);
  return reduceWheel(start.state, { type: "move", point: to, shift: false, units: "in" }, game)
    .state;
}

function feedbackOf(game: GameState, state: WheelState): WheelFeedback {
  const feedback = wheelFeedback(state, game);
  if (feedback === null) {
    throw new Error("No wheel feedback");
  }
  return feedback;
}

function offBy(actual: PlanePoint | undefined, expected: PlanePoint): number {
  return actual === undefined
    ? Number.POSITIVE_INFINITY
    : Math.hypot(actual.x - expected.x, actual.y - expected.y);
}

describe("wheelFeedback", () => {
  it('[wheel.feedback#label] ghosts at the start and a 75 mm arc reading 4.6"', () => {
    const game = wheelRank();
    const feedback = feedbackOf(
      game,
      wheeled(game, [RANK], "left", { x: -23.1, y: -23.1 }, { x: 26.9, y: 98.1 }),
    );

    expect(feedback.ghosts.map(({ position }) => position)).toEqual([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 50, y: 0 },
    ]);
    expect(feedback.pivot).toEqual({ x: 62.5, y: 12.5 });
    expect(feedback.radius).toBeCloseTo(75);
    expect(offBy(feedback.from, { x: -12.5, y: 12.5 })).toBeLessThanOrEqual(1);
    expect(offBy(feedback.to, { x: 62.5, y: 87.5 })).toBeLessThanOrEqual(1);
    expect(feedback.distanceMm).toBeCloseTo(117.8, 1);
    expect(formatDistance(feedback.distanceMm, "in")).toBe('4.6"');
  });

  it("[wheel.feedback#centimetres] wheeling back about the left pivot reads 11.8 cm at (-12.5, 87.5)", () => {
    const game = wheelRank();
    const feedback = feedbackOf(
      game,
      wheeled(game, [RANK], "right", { x: 73.1, y: -23.1 }, { x: 23.1, y: 98.1 }),
    );

    expect(feedback.turn).toBe(-900);
    expect(offBy(feedback.from, { x: 62.5, y: 12.5 })).toBeLessThanOrEqual(1);
    expect(offBy(feedback.to, { x: -12.5, y: 87.5 })).toBeLessThanOrEqual(1);
    expect(formatDistance(feedback.distanceMm, "cm")).toBe("11.8 cm");
  });

  it("[wheel.feedback#group] six ghosts and the whole line's width: 10.8\"", () => {
    const game = line();
    const feedback = feedbackOf(
      game,
      wheeled(game, [U1, U2], "left", { x: -23.1, y: -23.1 }, { x: 126.9, y: 198.1 }),
    );

    expect(feedback.ghosts).toHaveLength(6);
    expect(feedback.radius).toBeCloseTo(175);
    expect(feedback.distanceMm).toBeCloseTo(274.9, 1);
    expect(formatDistance(feedback.distanceMm, "in")).toBe('10.8"');
  });

  it("[wheel.feedback#edge] a wheel stopped by the table edge measures the drawn turn", () => {
    const game = tableWith(standAt("A", SQUARE_25, 902));
    const feedback = feedbackOf(
      game,
      wheeled(game, [unitId(0)], "left", { x: 878.9, y: -23.1 }, { x: 914.5, y: 62.9 }),
    );

    expect(feedback.turn).toBeGreaterThanOrEqual(900);
    expect(feedback.turn).toBeLessThanOrEqual(925);
    expect(['1.5"', '1.6"']).toContain(formatDistance(feedback.distanceMm, "in"));
  });

  it("[wheel.feedback#ends] shows nothing while idle or for units that are gone", () => {
    const game = wheelRank();
    const state = wheeled(game, [RANK], "left", { x: -23.1, y: -23.1 }, { x: 26.9, y: 98.1 });

    expect(wheelFeedback(IDLE_WHEEL, game)).toBeNull();
    expect(wheelFeedback(state, tableWith())).toBeNull();
  });
});

describe("wheel geometry", () => {
  it("[wheel.feedback#label] the distance is the width times the turn in radians", () => {
    expect(wheelDistance(75, 900)).toBeCloseTo((75 * Math.PI) / 2);
    expect(wheelDistance(75, -900)).toBeCloseTo((75 * Math.PI) / 2);
    expect(wheelDistance(75, 0)).toBe(0);
  });

  it("[wheel.feedback#label] turns a point clockwise about a centre", () => {
    expect(offBy(turnedAbout({ x: 0, y: 10 }, { x: 0, y: 0 }, 900), { x: 10, y: 0 })).toBeCloseTo(
      0,
    );
    expect(offBy(turnedAbout({ x: 0, y: 10 }, { x: 0, y: 0 }, -900), { x: -10, y: 0 })).toBeCloseTo(
      0,
    );
  });

  it("[wheel.feedback#label] the arc runs from `from` to `to` in segments of at most 1°", () => {
    const game = wheelRank();
    const feedback = feedbackOf(
      game,
      wheeled(game, [RANK], "left", { x: -23.1, y: -23.1 }, { x: 26.9, y: 98.1 }),
    );
    const arc = wheelArc(feedback);

    expect(arc).toHaveLength(91);
    expect(offBy(arc[0], feedback.from)).toBeCloseTo(0);
    expect(offBy(arc.at(-1), feedback.to)).toBeCloseTo(0);
    for (const point of arc) {
      expect(offBy(point, feedback.pivot)).toBeCloseTo(75);
    }
    const step = (2 * Math.PI * 75) / 360;
    for (const [index, point] of arc.slice(1).entries()) {
      expect(offBy(point, arc[index] ?? point)).toBeLessThanOrEqual(step + 1e-9);
    }
  });

  it("[wheel.feedback#label] an arc with no turn is one zero-length segment", () => {
    const feedback: WheelFeedback = {
      ghosts: [],
      pivot: { x: 0, y: 0 },
      from: { x: 10, y: 0 },
      to: { x: 10, y: 0 },
      radius: 10,
      turn: 0,
      distanceMm: 0,
    };

    expect(wheelArc(feedback)).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 0 },
    ]);
  });
});
