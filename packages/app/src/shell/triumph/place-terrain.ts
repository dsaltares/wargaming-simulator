import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { nanoid } from "nanoid";
import { switchTerrainMode, type TerrainModeStores } from "#/logic/terrain-mode.ts";
import type { LaidOutPiece } from "#/logic/triumph/terrain-layout.ts";

export type PlaceTerrainStores = TerrainModeStores & { store: GameStore };

// req: tgen.place
/** Replaces the terrain with the layout in one `terrain.set`, then turns terrain mode on with nothing selected. */
export function placeTerrain(
  stores: PlaceTerrainStores,
  layout: readonly LaidOutPiece[],
  newId: () => EntityId = nanoid,
): boolean {
  const pieces = layout.map((piece) => ({ ...piece, id: newId() }));
  const result = stores.store.dispatch({ type: "terrain.set", args: { pieces } });
  if (!result.ok) {
    return false;
  }
  switchTerrainMode(stores, true);
  // switchTerrainMode does nothing when terrain mode is already on.
  stores.terrain.setTerrain({ mode: true, selection: [], drawing: null });
  stores.selection.dispatch({ type: "cleared" });
  return true;
}
