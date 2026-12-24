import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useStore } from "zustand/react";
import type { TerrainStore } from "./terrain-store.ts";

// req: terrain-mode.toggle
/** Whether terrain mode is on. */
export function useTerrainMode(terrain: TerrainStore): boolean {
  return useStore(terrain, (view) => view.mode);
}

// req: terrain-select.highlight, terrain-mode.exclusive
/** Whether the piece is selected, which counts only in terrain mode. */
export function useIsPieceSelected(terrain: TerrainStore, id: EntityId): boolean {
  return useStore(terrain, ({ mode, selection }) => mode && selection.includes(id));
}

// req: terrain-delete.selected, terrain-select.all
/** Whether terrain mode is on with at least one piece selected. */
export function useHasPieceSelection(terrain: TerrainStore): boolean {
  return useStore(terrain, ({ mode, selection }) => mode && selection.length > 0);
}

// req: terrain-edit.dialog
/** The one selected piece's ID in terrain mode, or null with none or several selected. */
export function useOnlySelectedPiece(terrain: TerrainStore): EntityId | null {
  return useStore(terrain, ({ mode, selection }) =>
    mode && selection.length === 1 ? (selection[0] ?? null) : null,
  );
}

// req: clip.menu
/** Whether a path is being drawn. */
export function useIsDrawing(terrain: TerrainStore): boolean {
  return useStore(terrain, (view) => view.drawing !== null);
}
