import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useCallback, useSyncExternalStore } from "react";
import type { TerrainStore } from "./terrain-store.ts";

// req: terrain-mode.toggle
/** Whether terrain mode is on. */
export function useTerrainMode(terrain: TerrainStore): boolean {
  const select = useCallback(() => terrain.getTerrain().mode, [terrain]);
  return useSyncExternalStore(terrain.subscribe, select);
}

// req: terrain-select.highlight, terrain-mode.exclusive
/** Whether the piece is selected, which counts only in terrain mode. */
export function useIsPieceSelected(terrain: TerrainStore, id: EntityId): boolean {
  const select = useCallback(() => {
    const { mode, selection } = terrain.getTerrain();
    return mode && selection.includes(id);
  }, [terrain, id]);
  return useSyncExternalStore(terrain.subscribe, select);
}

// req: terrain-delete.selected, terrain-select.all
/** Whether terrain mode is on with at least one piece selected. */
export function useHasPieceSelection(terrain: TerrainStore): boolean {
  const select = useCallback(() => {
    const { mode, selection } = terrain.getTerrain();
    return mode && selection.length > 0;
  }, [terrain]);
  return useSyncExternalStore(terrain.subscribe, select);
}

// req: terrain-edit.dialog
/** The one selected piece's ID in terrain mode, or null with none or several selected. */
export function useOnlySelectedPiece(terrain: TerrainStore): EntityId | null {
  const select = useCallback(() => {
    const { mode, selection } = terrain.getTerrain();
    return mode && selection.length === 1 ? (selection[0] ?? null) : null;
  }, [terrain]);
  return useSyncExternalStore(terrain.subscribe, select);
}

// req: clip.menu
/** Whether a path is being drawn. */
export function useIsDrawing(terrain: TerrainStore): boolean {
  const select = useCallback(() => terrain.getTerrain().drawing !== null, [terrain]);
  return useSyncExternalStore(terrain.subscribe, select);
}
