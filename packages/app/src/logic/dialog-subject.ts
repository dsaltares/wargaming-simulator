import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

/** The unit or terrain piece an open dialog is about, or none. */
export type DialogSubject = { unitId: EntityId } | { pieceId: EntityId } | null;

// req: online.interrupt
/** Whether the dialog's unit or piece is no longer in the game: the dialog then closes. */
export function isSubjectGone(
  subject: DialogSubject,
  game: Pick<GameState, "units" | "terrain">,
): boolean {
  if (subject === null) {
    return false;
  }
  return "unitId" in subject
    ? !game.units.some(({ id }) => id === subject.unitId)
    : !game.terrain.some(({ id }) => id === subject.pieceId);
}
