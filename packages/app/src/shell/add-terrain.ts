import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { AreaSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { TableEdge } from "@wargaming/core/model/terrain-edge.ts";
import { hasFlatSide, type TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { nanoid } from "nanoid";
import { roundedOntoTable } from "#/logic/path-draw.ts";
import { coastPlacement, halfOvalPose } from "#/logic/terrain-edge-place.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import { selectPieces, type TerrainStore } from "#/renderer/terrain-store.ts";

export type AddTerrainStores = {
  store: GameStore;
  camera: Pick<CameraStore, "getParams">;
  terrain: Pick<TerrainStore, "getTerrain" | "setTerrain">;
};

/** A coast's edge and depth in mm; its width is the edge's length on the table. */
export type CoastChoice = { type: "coast"; edge: TableEdge; depth: number };

/** A gallery choice: a model, which has no size to ask for, an area with its size, or a coast. */
export type NewTerrain = { kind: TerrainKind; size: AreaSize | { type: "model" } | CoastChoice };

type Placement = Pick<TerrainPiece, "position" | "facing" | "size">;

// req: gallery.place, gallery.place-edge, gallery.coast
function placement(table: Table, focus: PlanePoint, { size }: NewTerrain): Placement {
  if (size.type === "coast") {
    return coastPlacement(table, size.edge, size.depth);
  }
  if (size.type === "area" && hasFlatSide(size.outline)) {
    return { ...halfOvalPose(table, focus, size), size };
  }
  return { position: roundedOntoTable(focus, table), facing: 0, size };
}

// req: gallery.place
/** Adds the piece where `gallery.place` says, with a new ID, and makes it the only selected piece. */
export function addTerrainAtFocus(
  { store, camera, terrain }: AddTerrainStores,
  chosen: NewTerrain,
  newId: () => EntityId = nanoid,
): void {
  const piece = {
    id: newId(),
    kind: chosen.kind,
    ...placement(store.getState().table, camera.getParams().focus, chosen),
  };
  const result = store.dispatch({ type: "terrain.add", args: { piece } });
  if (result.ok) {
    selectPieces(terrain, { type: "all", pieceIds: [piece.id] });
  }
}
