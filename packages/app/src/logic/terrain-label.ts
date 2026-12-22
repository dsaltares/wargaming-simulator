import { gameOf } from "@wargaming/core/model/game-id.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { kindLabel } from "./terrain-catalog.ts";

export type TerrainLabel = { text: string; at: PlanePoint };

// req: terrain-label.hover, pack.terrain
/** "<name> · <category>" over the piece's position, or null when there is no such piece. */
export function terrainLabel(state: GameState, pieceId: EntityId | null): TerrainLabel | null {
  const piece = state.terrain.find(({ id }) => id === pieceId);
  if (piece === undefined) {
    return null;
  }
  const { name, type } = kindLabel(gameOf(state), piece.kind);
  return { text: `${name} · ${type}`, at: piece.position };
}
