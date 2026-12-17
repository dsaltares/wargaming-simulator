import type { Command } from "@wargaming/core/commands/command.ts";
import { footprint } from "@wargaming/core/model/footprint.ts";
import { unitCentre, unitStands } from "@wargaming/core/model/formation.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { rotateStand, rotateUnit } from "@wargaming/core/model/placement.ts";
import { support } from "@wargaming/core/model/support.ts";
import { add, dot, scale, sub } from "@wargaming/core/model/vector.ts";
import type { TurnTarget } from "./selection.ts";

// req: rotate.handle
/** How far beyond the footprints' farthest point the handle's centre lies, in mm. */
export const HANDLE_REACH = 15;

const FULL_TURN = 3600;
const HALF_TURN = 1800;
/** A Shift turn snaps to multiples of 15°, in tenths. */
const SHIFT_STEP = 150;

export type Turnable = Exclude<TurnTarget, { kind: "none" }>;

/** A target's stands, first in `standIds` order: the first one's facing is the target's. */
type Members = readonly [Stand, ...Stand[]];

/** A turn with the rotate handle, as plain view state: never part of the game state. */
export type RotateState =
  | { kind: "idle" }
  | {
      kind: "turning";
      target: Turnable;
      /** The target's facing when the turn started. */
      start: number;
      /** The target's stands as the unit.rotate or stand.rotate command would leave them. */
      stands: Members;
    };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type RotateEvent =
  | { type: "press"; target: Turnable }
  | { type: "move"; point: PlanePoint; shift: boolean }
  | { type: "release" }
  | { type: "cancel" };

export type RotateResult = { state: RotateState; command?: Command };

export const IDLE_ROTATE: RotateState = { kind: "idle" };

// req: rotate.handle
/** Whether the handle is drawn: there is a target and no drag is in progress. */
export function showsHandle(target: TurnTarget, dragging: boolean): target is Turnable {
  return target.kind !== "none" && !dragging;
}

// req: rotate.stick
/** Where a handle's ball is, and the bearing to it from what the handle turns. */
export type HandlePose = { centre: PlanePoint; facing: number };

// req: rotate.handle, terrain-turn.handle
/** The unit vector along a facing, in tenths of a degree. */
export function facingDirection(facing: number): PlanePoint {
  const angle = (facing / 10) * (Math.PI / 180);
  return { x: Math.sin(angle), y: Math.cos(angle) };
}

// req: rotate.handle, rotate.stick
/**
 * On the line from the target's centre against its drawn facing, 15 mm beyond the farthest point
 * of its footprints in that direction, facing away from the target.
 */
export function handlePose(
  state: RotateState,
  target: Turnable,
  game: GameState,
): HandlePose | null {
  const turning = state.kind === "turning" && sameTarget(state.target, target);
  const stands = turning ? state.stands : members(game, target);
  if (stands === undefined) {
    return null;
  }
  const facing = stands[0].facing;
  const centre = turnCentre(game, target, stands);
  const behind = scale(facingDirection(facing), -1);
  const rear = Math.max(
    ...stands.map((stand) => dot(sub(support(footprint(stand), 0)(behind), centre), behind)),
  );
  return {
    centre: add(centre, scale(behind, rear + HANDLE_REACH)),
    facing: (facing + HALF_TURN) % FULL_TURN,
  };
}

/** Decides the next turn state and, on a release that turned the target, the command to dispatch. */
export function reduceRotate(
  state: RotateState,
  event: RotateEvent,
  game: GameState,
): RotateResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startTurn(event.target, game) : state };
    case "move":
      return { state: moveTurn(state, event, game) };
    case "release":
      return releaseTurn(state);
    case "cancel":
      // req: rotate.drag
      return { state: IDLE_ROTATE };
  }
}

/** The target's stands, in the game's order: a unit's in `standIds` order. */
export function targetStands(game: GameState, target: Turnable): Stand[] {
  if (target.kind === "stand") {
    return game.stands.filter(({ id }) => id === target.standId);
  }
  const unit = game.units.find(({ id }) => id === target.unitId);
  return unit === undefined ? [] : unitStands(unit, game.stands);
}

// req: rotate.drag, terrain-turn.handle
/** The facing toward `point` from `centre`, to the tenth, or to 15° with Shift. */
export function bearing(centre: PlanePoint, point: PlanePoint, shift: boolean): number {
  const degrees = (Math.atan2(point.x - centre.x, point.y - centre.y) * 180) / Math.PI;
  const tenths = shift ? Math.round(degrees / 15) * SHIFT_STEP : Math.round(degrees * 10);
  return (((tenths % FULL_TURN) + FULL_TURN) % FULL_TURN) + 0;
}

// req: rotate.drag
function startTurn(target: Turnable, game: GameState): RotateState {
  const stands = members(game, target);
  return stands === undefined
    ? IDLE_ROTATE
    : { kind: "turning", target, start: stands[0].facing, stands };
}

// req: rotate.drag
function moveTurn(
  state: RotateState,
  event: Extract<RotateEvent, { type: "move" }>,
  game: GameState,
): RotateState {
  if (state.kind === "idle") {
    return state;
  }
  const stands = members(game, state.target);
  if (stands === undefined) {
    return IDLE_ROTATE;
  }
  // The target faces away from the pointer, so the handle behind it stays under the pointer.
  const facing = bearing(event.point, turnCentre(game, state.target, stands), event.shift);
  // The same walk as the command, so the preview is what it will leave.
  const turned = nonEmpty(turnedStands(game, state.target, facing));
  return turned === undefined ? IDLE_ROTATE : { ...state, stands: turned };
}

// req: rotate.drag
function releaseTurn(state: RotateState): RotateResult {
  if (state.kind === "idle" || state.stands[0].facing === state.start) {
    return { state: IDLE_ROTATE };
  }
  return { state: IDLE_ROTATE, command: rotateCommand(state.target, state.stands[0].facing) };
}

// req: rotate.drag, rotate.keys
export function rotateCommand(target: Turnable, facing: number): Command {
  return target.kind === "unit"
    ? { type: "unit.rotate", args: { unitId: target.unitId, facing } }
    : { type: "stand.rotate", args: { standId: target.standId, facing } };
}

// req: rotate.keys
export function targetFacing(game: GameState, target: Turnable): number | undefined {
  return members(game, target)?.[0].facing;
}

// req: rotate.drag
function turnCentre(game: GameState, target: Turnable, stands: Members): PlanePoint {
  const unit = target.kind === "unit" ? findUnit(game, target.unitId) : undefined;
  return unit === undefined ? stands[0].position : unitCentre(unit, stands);
}

function members(game: GameState, target: Turnable): Members | undefined {
  return nonEmpty(targetStands(game, target));
}

function nonEmpty(stands: readonly Stand[]): Members | undefined {
  const [first, ...rest] = stands;
  return first === undefined ? undefined : [first, ...rest];
}

function turnedStands(game: GameState, target: Turnable, facing: number): Stand[] {
  if (target.kind === "unit") {
    return rotateUnit(game, target.unitId, facing);
  }
  return targetStands(game, target).map((stand) => ({
    ...stand,
    facing: rotateStand(game, stand.id, facing),
  }));
}

function sameTarget(a: Turnable, b: Turnable): boolean {
  return a.kind === "unit"
    ? b.kind === "unit" && a.unitId === b.unitId
    : b.kind === "stand" && a.standId === b.standId;
}

function findUnit(game: GameState, unitId: EntityId) {
  return game.units.find(({ id }) => id === unitId);
}
