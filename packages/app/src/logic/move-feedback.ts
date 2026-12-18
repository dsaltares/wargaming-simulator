import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type DragState, drawnStand } from "./drag.ts";

/** A dragged stand drawn faintly where it started. */
export type Ghost = { standId: EntityId; position: Point; facing: number; base: Base };

/** What a drag that moves stands shows: the ghosts and the move line from `from` to `to`. */
export type MoveFeedback = {
  ghosts: Ghost[];
  /** The grabbed stand's start centre. */
  from: Point;
  /** The grabbed stand's drawn centre. */
  to: Point;
  /** The line's length, in mm: the offset the move command would apply. */
  length: number;
};

// req: drag.ghost, drag.distance, snap.release
/** The feedback to draw for a drag, or null when it shows none. */
export function moveFeedback(drag: DragState, game: GameState): MoveFeedback | null {
  if (drag.kind !== "dragging" || !drag.selected || drag.swap !== undefined || drag.held) {
    return null;
  }
  const { standIds, start: from } = drag;
  const dragged = game.stands.filter(({ id }) => standIds.includes(id));
  const ghosts = dragged.map(({ id, position, facing, base }) => ({
    standId: id,
    position,
    facing,
    base,
  }));
  const grabbed = dragged.find(({ id }) => id === standIds[0]);
  const to = grabbed === undefined ? from : drawnStand(drag, grabbed, game).position;
  return { ghosts, from, to, length: Math.hypot(to.x - from.x, to.y - from.y) };
}
