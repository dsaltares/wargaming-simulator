import type { Command } from "@wargaming/core/commands/command.ts";
import { clampStandPosition } from "@wargaming/core/model/clamp.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

/** A stand drag, as plain view state: never part of the game state. */
export type DragState =
  | { kind: "idle" }
  | {
      kind: "dragging";
      standId: EntityId;
      /** The grabbed table point minus the stand's centre, in mm. */
      offset: PlanePoint;
      /** The stand's centre when the drag started. */
      start: Point;
      /** Where the stand is drawn: what the stand.move command would produce. */
      preview: Point;
    };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type DragEvent =
  | { type: "press"; standId: EntityId; point: PlanePoint }
  | { type: "move"; point: PlanePoint }
  | { type: "release" }
  | { type: "cancel" };

export type DragResult = { state: DragState; command?: Command };

export const IDLE_DRAG: DragState = { kind: "idle" };

/** Decides the next drag state and, on a release that moved the stand, the command to dispatch. */
export function reduceDrag(state: DragState, event: DragEvent, game: GameState): DragResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startDrag(event.standId, event.point, game) : state };
    case "move":
      return { state: moveDrag(state, event.point, game) };
    case "release":
      return releaseDrag(state);
    case "cancel":
      // req: drag.cancel
      return { state: IDLE_DRAG };
  }
}

/** Where to draw the stand: the drag preview while it is dragged, else its game position. */
export function drawnPosition(state: DragState, stand: Stand): Point {
  return state.kind === "dragging" && state.standId === stand.id ? state.preview : stand.position;
}

// req: drag.move
function startDrag(standId: EntityId, point: PlanePoint, game: GameState): DragState {
  const stand = findStand(game, standId);
  if (stand === undefined) {
    return IDLE_DRAG;
  }
  const { position } = stand;
  return {
    kind: "dragging",
    standId,
    offset: { x: point.x - position.x, y: point.y - position.y },
    start: position,
    preview: position,
  };
}

// req: drag.clamp
function moveDrag(state: DragState, point: PlanePoint, game: GameState): DragState {
  if (state.kind === "idle") {
    return state;
  }
  const stand = findStand(game, state.standId);
  if (stand === undefined) {
    return IDLE_DRAG;
  }
  // The same clamp as the stand.move command, which also rounds to whole mm (Math.round), so
  // the preview is exactly where the command will put the stand.
  const target = { x: point.x - state.offset.x, y: point.y - state.offset.y };
  return { ...state, preview: clampStandPosition(game.table, stand, target) };
}

// req: drag.move
// req: drag.cancel
function releaseDrag(state: DragState): DragResult {
  if (state.kind === "idle" || samePoint(state.preview, state.start)) {
    return { state: IDLE_DRAG };
  }
  return {
    state: IDLE_DRAG,
    command: { type: "stand.move", args: { standId: state.standId, to: state.preview } },
  };
}

function findStand(game: GameState, standId: EntityId): Stand | undefined {
  return game.stands.find(({ id }) => id === standId);
}

function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}
