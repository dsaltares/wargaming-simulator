import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { TERRAIN_KINDS } from "@wargaming/core/model/terrain-kinds.ts";
import { CATEGORIES_INFO, TERRAIN_CATALOG } from "./terrain-catalog.ts";

export type TerrainLabel = { text: string; at: PlanePoint };

// req: terrain-label.hover
/** "<name> · <category>" over the piece's position, or null when there is no such piece. */
export function terrainLabel(state: GameState, pieceId: EntityId | null): TerrainLabel | null {
  const piece = state.terrain.find(({ id }) => id === pieceId);
  if (piece === undefined) {
    return null;
  }
  const { category } = TERRAIN_KINDS[piece.kind];
  const text = `${TERRAIN_CATALOG[piece.kind].name} · ${CATEGORIES_INFO[category].name}`;
  return { text, at: piece.position };
}
