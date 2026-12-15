import type { Command } from "@wargaming/core/commands/command.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { rotateStand } from "@wargaming/core/model/placement.ts";
import type { Selection } from "./selection.ts";

// req: rotate.handle
/** How far beyond the base's front the handle's centre lies, in mm. */
export const HANDLE_REACH = 15;

const FULL_TURN = 3600;
/** A Shift turn snaps to multiples of 15°, in tenths. */
const SHIFT_STEP = 150;

/** A turn with the rotate handle, as plain view state: never part of the game state. */
export type RotateState =
  | { kind: "idle" }
  | {
      kind: "turning";
      standId: EntityId;
      /** The stand's facing when the turn started. */
      start: number;
      /** How the stand is drawn: the facing the stand.rotate command would leave it at. */
      preview: number;
    };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type RotateEvent =
  | { type: "press"; standId: EntityId }
  | { type: "move"; point: PlanePoint; shift: boolean }
  | { type: "release" }
  | { type: "cancel" };

export type RotateResult = { state: RotateState; command?: Command };

export const IDLE_ROTATE: RotateState = { kind: "idle" };

// req: rotate.handle
/** Whether the handle is drawn: exactly one stand selected and no drag in progress. */
export function showsHandle(selection: Selection, dragging: boolean): boolean {
  return selection.length === 1 && !dragging;
}

// req: rotate.handle
/** The handle's centre: on the line from the stand's centre along `facing`, beyond its front. */
export function handleCentre(stand: Stand, facing: number): PlanePoint {
  const reach = halfDepth(stand.base) + HANDLE_REACH;
  const angle = (facing / 10) * (Math.PI / 180);
  return {
    x: stand.position.x + reach * Math.sin(angle),
    y: stand.position.y + reach * Math.cos(angle),
  };
}

function halfDepth(base: Base): number {
  return (base.shape === "round" ? base.diameter : base.depth) / 2;
}

/** Decides the next turn state and, on a release that turned the stand, the command to dispatch. */
export function reduceRotate(
  state: RotateState,
  event: RotateEvent,
  game: GameState,
): RotateResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startTurn(event.standId, game) : state };
    case "move":
      return { state: moveTurn(state, event, game) };
    case "release":
      return releaseTurn(state);
    case "cancel":
      // req: rotate.drag
      return { state: IDLE_ROTATE };
  }
}

/** How to draw the stand: the turn's preview while it is turned, else its game facing. */
export function drawnFacing(state: RotateState, stand: Stand): number {
  return state.kind === "turning" && state.standId === stand.id ? state.preview : stand.facing;
}

// req: rotate.drag
/** The facing toward `point` from `centre`, to the tenth, or to 15° with Shift. */
export function bearing(centre: PlanePoint, point: PlanePoint, shift: boolean): number {
  const degrees = (Math.atan2(point.x - centre.x, point.y - centre.y) * 180) / Math.PI;
  const tenths = shift ? Math.round(degrees / 15) * SHIFT_STEP : Math.round(degrees * 10);
  return (((tenths % FULL_TURN) + FULL_TURN) % FULL_TURN) + 0;
}

// req: rotate.drag
function startTurn(standId: EntityId, game: GameState): RotateState {
  const stand = findStand(game, standId);
  if (stand === undefined) {
    return IDLE_ROTATE;
  }
  return { kind: "turning", standId, start: stand.facing, preview: stand.facing };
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
  const stand = findStand(game, state.standId);
  if (stand === undefined) {
    return IDLE_ROTATE;
  }
  // The same walk as the stand.rotate command, so the preview is the facing it will leave.
  const target = bearing(stand.position, event.point, event.shift);
  return { ...state, preview: rotateStand(game, stand.id, target) };
}

// req: rotate.drag
function releaseTurn(state: RotateState): RotateResult {
  if (state.kind === "idle" || state.preview === state.start) {
    return { state: IDLE_ROTATE };
  }
  return {
    state: IDLE_ROTATE,
    command: { type: "stand.rotate", args: { standId: state.standId, facing: state.preview } },
  };
}

function findStand(game: GameState, standId: EntityId): Stand | undefined {
  return game.stands.find(({ id }) => id === standId);
}
