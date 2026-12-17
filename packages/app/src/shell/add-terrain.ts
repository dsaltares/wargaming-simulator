import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { nanoid } from "nanoid";
import { roundedOntoTable } from "#/logic/path-draw.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import { selectPieces, type TerrainStore } from "#/renderer/terrain-store.ts";

export type AddTerrainStores = {
  store: GameStore;
  camera: Pick<CameraStore, "getParams">;
  terrain: Pick<TerrainStore, "getTerrain" | "setTerrain">;
};

/** A gallery choice: a model, which has no size to ask for, or an area with its size. */
export type NewTerrain = { kind: TerrainKind; size: AreaSize | { type: "model" } };

// req: gallery.place
/** Adds the piece at the focus, facing 0, with a new ID, and makes it the only selected piece. */
export function addTerrainAtFocus(
  { store, camera, terrain }: AddTerrainStores,
  { kind, size }: NewTerrain,
  newId: () => EntityId = nanoid,
): void {
  const piece = {
    id: newId(),
    kind,
    position: roundedOntoTable(camera.getParams().focus, store.getState().table),
    facing: 0,
    size,
  };
  const result = store.dispatch({ type: "terrain.add", args: { piece } });
  if (result.ok) {
    selectPieces(terrain, { type: "all", pieceIds: [piece.id] });
  }
}
