import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { AreaSize, TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { nanoid } from "nanoid";
import type { Vec2 } from "#/logic/camera.ts";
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
/** The focus rounded to whole mm per axis, moved onto the table if off it. */
export function placementPoint(focus: Vec2, table: Table): Point {
  const halfWidth = Math.floor(table.width / 2);
  const halfDepth = Math.floor(table.depth / 2);
  return {
    x: clamp(Math.round(focus.x), halfWidth),
    y: clamp(Math.round(focus.y), halfDepth),
  };
}

function clamp(value: number, half: number): number {
  return Math.min(Math.max(value, -half), half);
}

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
    position: placementPoint(camera.getParams().focus, store.getState().table),
    facing: 0,
    size,
  } as TerrainPiece;
  const result = store.dispatch({ type: "terrain.add", args: { piece } });
  if (result.ok) {
    selectPieces(terrain, { type: "all", pieceIds: [piece.id] });
  }
}
