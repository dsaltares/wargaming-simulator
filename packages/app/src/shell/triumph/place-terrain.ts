import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { nanoid } from "nanoid";
import { switchTerrainMode, type TerrainModeStores } from "#/logic/terrain-mode.ts";
import type { LaidOutPiece } from "#/logic/triumph/terrain-layout.ts";

export type PlaceTerrainStores = TerrainModeStores & { store: GameStore };

export type Placement = { battle: Battle; layout: readonly LaidOutPiece[] };

// req: tgen.place, tgen.deploy
/**
 * Starts the deployment with one `battle.set`, then replaces the terrain with the layout in one
 * `terrain.set`, so that one undo takes back only the terrain; turns terrain mode off with nothing selected.
 */
export function placeTerrain(
  stores: PlaceTerrainStores,
  { battle, layout }: Placement,
  newId: () => EntityId = nanoid,
): boolean {
  const { store } = stores;
  if (!store.dispatch({ type: "battle.set", args: { battle } }).ok) {
    return false;
  }
  const pieces = layout.map((piece) => ({ ...piece, id: newId() }));
  if (!store.dispatch({ type: "terrain.set", args: { pieces } }).ok) {
    store.undo();
    return false;
  }
  switchTerrainMode(stores, { on: false });
  stores.selection.dispatch({ type: "cleared" });
  return true;
}
