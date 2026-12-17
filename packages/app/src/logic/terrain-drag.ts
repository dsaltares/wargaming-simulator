import type { Command } from "@wargaming/core/commands/command.ts";
import { clampTerrainOffset } from "@wargaming/core/commands/terrain-move.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainSelection } from "./terrain-selection.ts";

/** A drag of the selected pieces, as plain view state: never part of the game state. */
export type TerrainDragState =
  | { kind: "idle" }
  | {
      kind: "dragging";
      /** The dragged pieces: the selection once the pressed piece is in it. */
      pieceIds: readonly EntityId[];
      /** The table point pressed, in mm. */
      grab: PlanePoint;
      /** How far the pieces are drawn from where they started: what `terrain.move` would give. */
      offset: Point;
      /** Whether the selection has taken the pressed piece yet. */
      selected: boolean;
    };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type TerrainDragEvent =
  | { type: "press"; pieceId: EntityId; point: PlanePoint; shift: boolean }
  | { type: "move"; point: PlanePoint }
  | { type: "release" }
  | { type: "cancel" };

/** The next state, the command to dispatch on a release, and the selection to apply. */
export type TerrainDragResult = {
  state: TerrainDragState;
  command?: Command;
  select?: TerrainSelection;
};

export const IDLE_TERRAIN_DRAG: TerrainDragState = { kind: "idle" };

const NO_OFFSET: Point = { x: 0, y: 0 };

// req: terrain-drag.move
/** Decides the next drag state and, on a release that moved the pieces, the command to dispatch. */
export function reduceTerrainDrag(
  state: TerrainDragState,
  event: TerrainDragEvent,
  game: GameState,
  selection: TerrainSelection,
): TerrainDragResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startDrag(event, game, selection) : state };
    case "move":
      return moveDrag(state, event.point, game);
    case "release":
      return releaseDrag(state);
    case "cancel":
      return { state: IDLE_TERRAIN_DRAG };
  }
}

// req: terrain-drag.move
/** The selection once the pressed piece is in it: only it, or added with Shift. */
function grabbedSelection(selection: TerrainSelection, pieceId: EntityId, shift: boolean) {
  if (selection.includes(pieceId)) {
    return selection;
  }
  return shift ? [...selection, pieceId] : [pieceId];
}

// req: terrain-drag.move
function startDrag(
  { pieceId, point, shift }: Extract<TerrainDragEvent, { type: "press" }>,
  game: GameState,
  selection: TerrainSelection,
): TerrainDragState {
  const present = new Set(game.terrain.map(({ id }) => id));
  if (!present.has(pieceId)) {
    return IDLE_TERRAIN_DRAG;
  }
  const grabbed = grabbedSelection(selection, pieceId, shift);
  return {
    kind: "dragging",
    pieceIds: grabbed.filter((id) => present.has(id)),
    grab: point,
    offset: NO_OFFSET,
    selected: grabbed === selection,
  };
}

// req: terrain-drag.move
// The same clamp as `terrain.move`, so the preview is exactly where the command puts the pieces.
function moveDrag(state: TerrainDragState, point: PlanePoint, game: GameState): TerrainDragResult {
  if (state.kind === "idle") {
    return { state };
  }
  const listed = new Set(state.pieceIds);
  const pieces = game.terrain.filter(({ id }) => listed.has(id));
  if (pieces.length !== state.pieceIds.length) {
    return { state: IDLE_TERRAIN_DRAG };
  }
  const target = { x: roundMm(point.x - state.grab.x), y: roundMm(point.y - state.grab.y) };
  const offset = clampTerrainOffset(game.table, pieces, target);
  const next = { ...state, offset: { x: roundMm(offset.x), y: roundMm(offset.y) } };
  // A press that hasn't moved the pointer yet may still be a click, which selects by itself.
  if (state.selected || isZero(target)) {
    return { state: next };
  }
  return { state: { ...next, selected: true }, select: state.pieceIds };
}

// req: terrain-drag.move
function releaseDrag(state: TerrainDragState): TerrainDragResult {
  if (state.kind === "idle" || isZero(state.offset)) {
    return { state: IDLE_TERRAIN_DRAG };
  }
  return {
    state: IDLE_TERRAIN_DRAG,
    command: { type: "terrain.move", args: { terrainIds: [...state.pieceIds], by: state.offset } },
  };
}

function isZero({ x, y }: Point): boolean {
  return x === 0 && y === 0;
}
