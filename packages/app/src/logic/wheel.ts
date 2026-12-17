import type { Command } from "@wargaming/core/commands/command.ts";
import { axesAt, unitFacing, unitStands } from "@wargaming/core/model/formation.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { wheelUnits } from "@wargaming/core/model/placement.ts";
import { add, cross, dot, scale, sub } from "@wargaming/core/model/vector.ts";
import { type WheelPivot, wheelFrame } from "@wargaming/core/model/wheel.ts";
import { HANDLE_REACH, type HandlePose } from "./rotate.ts";
import type { Selection } from "./selection.ts";
import { type Units, unitMm } from "./units.ts";

/** A wheel with the wheel handles, as plain view state: never part of the game state. */
export type WheelState =
  | { kind: "idle" }
  | {
      kind: "wheeling";
      unitIds: readonly EntityId[];
      pivot: WheelPivot;
      pivotPoint: PlanePoint;
      /** The pointer's table point at the press. */
      press: PlanePoint;
      /** The width of the units' wheel frame, in mm. */
      width: number;
      /** The drawn turn, in tenths, positive clockwise: what `units.wheel` will turn. */
      turn: number;
      /** The units' stands as the `units.wheel` command would leave them. */
      stands: readonly Stand[];
    };

/** The wheel handle pressed, named by the rear corner it sits behind. */
export type WheelHandle = "left" | "right";

/** The wheel handles in the order `wheelHandlePoses` gives them. */
export const WHEEL_HANDLES: readonly WheelHandle[] = ["left", "right"];

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type WheelEvent =
  | { type: "press"; unitIds: readonly EntityId[]; handle: WheelHandle; point: PlanePoint }
  | { type: "move"; point: PlanePoint; shift: boolean; units: Units }
  | { type: "release" }
  | { type: "cancel" };

export type WheelResult = { state: WheelState; command?: Command };

export const IDLE_WHEEL: WheelState = { kind: "idle" };

// req: wheel.handles
/** The selected unit IDs when only units are selected and all face the same way; else none. */
export function wheelTarget(selection: Selection, game: GameState): readonly EntityId[] {
  if (selection.kind !== "units") {
    return [];
  }
  const units = selection.ids.map((id) => game.units.find((unit) => unit.id === id));
  const facings = new Set(
    units.map((unit) =>
      unit === undefined ? undefined : unitStands(unit, game.stands)[0]?.facing,
    ),
  );
  return facings.size === 1 && !facings.has(undefined) ? selection.ids : [];
}

// req: rotate.stick
/** Bearings from the rear-left and rear-right corners to their balls, relative to the facing. */
const BACK_LEFT = 2250;
const BACK_RIGHT = 1350;

// req: wheel.handles, rotate.stick
/**
 * The left and right wheel handles: each 15 mm from a rear corner of the units' wheel frame, back
 * along their facing and out to its side at 45°, facing away from that corner.
 */
export function wheelHandlePoses(game: GameState, unitIds: readonly EntityId[]): HandlePose[] {
  const units = game.units.filter((unit) => unitIds.includes(unit.id));
  const [first] = units;
  if (first === undefined) {
    return [];
  }
  const unitsFacing = unitFacing(first, game.stands);
  const { forward, right } = axesAt(unitsFacing);
  const frame = wheelFrame(units, game.stands);
  const reach = HANDLE_REACH / Math.SQRT2;
  const behind = (corner: PlanePoint, out: number, turn: number): HandlePose => ({
    centre: add(add(corner, scale(forward, -reach)), scale(right, out * reach)),
    facing: (unitsFacing + turn) % 3600,
  });
  return [behind(frame.rearLeft, -1, BACK_LEFT), behind(frame.rearRight, 1, BACK_RIGHT)];
}

const HALF_TURN = 1800;

// req: wheel.swing, wheel.release
/** Decides the next wheel state and, on a release that wheeled the units, the command to dispatch. */
export function reduceWheel(state: WheelState, event: WheelEvent, game: GameState): WheelResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startWheel(event, game) : state };
    case "move":
      return { state: moveWheel(state, event, game) };
    case "release":
      return releaseWheel(state);
    case "cancel":
      return { state: IDLE_WHEEL };
  }
}

// req: wheel.swing
/** The angle at `centre` from `from` to `to`, in degrees from -180 to 180, positive clockwise. */
export function signedAngle(centre: PlanePoint, from: PlanePoint, to: PlanePoint): number {
  const a = sub(from, centre);
  const b = sub(to, centre);
  return (Math.atan2(cross(b, a), dot(a, b)) * 180) / Math.PI;
}

// req: wheel.swing
// The rear-left handle swings the left flank, so the unit turns about its front-right corner.
function startWheel(event: Extract<WheelEvent, { type: "press" }>, game: GameState): WheelState {
  const units = game.units.filter((unit) => event.unitIds.includes(unit.id));
  if (units.length === 0) {
    return IDLE_WHEEL;
  }
  const pivot: WheelPivot = event.handle === "left" ? "right" : "left";
  const frame = wheelFrame(units, game.stands);
  return {
    kind: "wheeling",
    unitIds: event.unitIds,
    pivot,
    pivotPoint: pivot === "left" ? frame.frontLeft : frame.frontRight,
    press: event.point,
    width: frame.width,
    turn: 0,
    stands: units.flatMap((unit) => unitStands(unit, game.stands)),
  };
}

// req: wheel.swing, wheel.snap
function moveWheel(
  state: WheelState,
  event: Extract<WheelEvent, { type: "move" }>,
  game: GameState,
): WheelState {
  if (state.kind === "idle") {
    return state;
  }
  const degrees = signedAngle(state.pivotPoint, state.press, event.point);
  const target = event.shift
    ? snappedTurn(degrees, state.width, event.units)
    : Math.round(degrees * 10);
  const before = firstStand(game, state.unitIds);
  if (before === undefined) {
    return IDLE_WHEEL;
  }
  // The same walk as the command; the turn is read back, so a wheel stopped short applies that.
  const stands = wheelUnits(game, state.unitIds, state.pivot, target);
  const after = stands.find(({ id }) => id === before.id) ?? before;
  return { ...state, stands, turn: turnBetween(before.facing, after.facing) };
}

// req: wheel.snap
/** The turn, in tenths, that makes the travelling corner's arc the nearest whole number of units. */
function snappedTurn(degrees: number, width: number, units: Units): number {
  const unit = unitMm(units);
  const whole = Math.round((width * Math.abs(degrees) * Math.PI) / 180 / unit);
  const tenths = Math.round((((whole * unit) / width) * HALF_TURN) / Math.PI);
  return Math.sign(degrees) * Math.min(HALF_TURN, tenths);
}

// req: wheel.release
function releaseWheel(state: WheelState): WheelResult {
  if (state.kind === "idle" || state.turn === 0) {
    return { state: IDLE_WHEEL };
  }
  const { unitIds, pivot, turn } = state;
  return {
    state: IDLE_WHEEL,
    command: { type: "units.wheel", args: { unitIds: [...unitIds], pivot, turn } },
  };
}

function firstStand(game: GameState, unitIds: readonly EntityId[]): Stand | undefined {
  const unit = game.units.find(({ id }) => id === unitIds[0]);
  return unit === undefined ? undefined : unitStands(unit, game.stands)[0];
}

/** The change from one facing to another, from -1800 to 1800 tenths. */
function turnBetween(from: number, to: number): number {
  const delta = (((to - from) % 3600) + 3600) % 3600;
  return delta > HALF_TURN ? delta - 2 * HALF_TURN : delta;
}
