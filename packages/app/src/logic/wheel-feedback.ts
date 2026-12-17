import { unitStands } from "@wargaming/core/model/formation.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { wheelFrame } from "@wargaming/core/model/wheel.ts";
import type { Ghost } from "./move-feedback.ts";
import type { WheelState } from "./wheel.ts";

/** What a wheel shows: the ghosts, and the arc the travelling front corner runs along. */
export type WheelFeedback = {
  ghosts: Ghost[];
  /** The front corner the units wheel about: the arc's centre. */
  pivot: PlanePoint;
  /** The travelling front corner's start. */
  from: PlanePoint;
  /** The travelling front corner's drawn place: the label's anchor. */
  to: PlanePoint;
  /** The arc's radius, in mm: the wheel frame's width. */
  radius: number;
  /** The drawn turn, in tenths, positive clockwise. */
  turn: number;
  /** The arc's length, in mm. */
  distanceMm: number;
};

const TENTHS_TO_RADIANS = Math.PI / 1800;
/** The arc's segments turn at most 1° each. */
const ARC_STEP = 10;

// req: wheel.feedback
/** The arc length a wheel of `width` covers when turned `turn` tenths. */
export function wheelDistance(width: number, turn: number): number {
  return width * Math.abs(turn) * TENTHS_TO_RADIANS;
}

// req: wheel.feedback
/** `point` turned `turn` tenths clockwise about `centre`, unrounded. */
export function turnedAbout(point: PlanePoint, centre: PlanePoint, turn: number): PlanePoint {
  const angle = turn * TENTHS_TO_RADIANS;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = point.x - centre.x;
  const y = point.y - centre.y;
  return { x: centre.x + x * cos + y * sin, y: centre.y - x * sin + y * cos };
}

// req: wheel.feedback
/** The feedback to draw for a wheel, or null when none is in progress. */
export function wheelFeedback(state: WheelState, game: GameState): WheelFeedback | null {
  if (state.kind !== "wheeling") {
    return null;
  }
  const units = game.units.filter(({ id }) => state.unitIds.includes(id));
  if (units.length === 0) {
    return null;
  }
  const frame = wheelFrame(units, game.stands);
  const from = state.pivot === "right" ? frame.frontLeft : frame.frontRight;
  const ghosts = units
    .flatMap((unit) => unitStands(unit, game.stands))
    .map(({ id, position, facing, base }) => ({ standId: id, position, facing, base }));
  return {
    ghosts,
    pivot: state.pivotPoint,
    from,
    to: turnedAbout(from, state.pivotPoint, state.turn),
    radius: frame.width,
    turn: state.turn,
    distanceMm: wheelDistance(frame.width, state.turn),
  };
}

// req: wheel.feedback
/** The arc's points from `from` to `to`, each segment turning at most 1°. */
export function wheelArc({ pivot, from, turn }: WheelFeedback): PlanePoint[] {
  const segments = Math.max(1, Math.ceil(Math.abs(turn) / ARC_STEP));
  return Array.from({ length: segments + 1 }, (_, index) =>
    turnedAbout(from, pivot, (turn * index) / segments),
  );
}
