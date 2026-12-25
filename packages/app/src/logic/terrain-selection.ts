import type { EntityId } from "@wargaming/core/model/ids.ts";

/** The selected pieces' IDs, in the order they were selected: view state. */
export type TerrainSelection = readonly EntityId[];

export type TerrainSelectionEvent =
  /** A left click in terrain mode: on a piece, or on empty table (`pieceId` null). */
  | { type: "click"; pieceId: EntityId | null; shift: boolean }
  /** Escape, or anything else that leaves nothing selected. */
  | { type: "cleared" }
  /** "Select all": every piece of the game, in `terrain` order. */
  | { type: "all"; pieceIds: readonly EntityId[] };

const NOTHING: TerrainSelection = [];

// req: terrain-select.click
/** The next terrain selection; the same array when nothing changed. */
export function reduceTerrainSelection(
  selection: TerrainSelection,
  event: TerrainSelectionEvent,
): TerrainSelection {
  switch (event.type) {
    case "click":
      return click(selection, event.pieceId, { shift: event.shift });
    case "cleared":
      return selection.length === 0 ? selection : NOTHING;
    case "all":
      return same(selection, event.pieceIds) ? selection : [...event.pieceIds];
  }
}

// req: terrain-select.click
function click(
  selection: TerrainSelection,
  pieceId: EntityId | null,
  { shift }: { shift: boolean },
) {
  if (pieceId === null) {
    return selection.length === 0 ? selection : NOTHING;
  }
  if (!shift) {
    return same(selection, [pieceId]) ? selection : [pieceId];
  }
  return selection.includes(pieceId)
    ? selection.filter((id) => id !== pieceId)
    : [...selection, pieceId];
}

function same(a: TerrainSelection, b: readonly EntityId[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}
