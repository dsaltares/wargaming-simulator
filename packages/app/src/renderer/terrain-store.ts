import type { GameStore } from "@wargaming/core/game-store.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

/** A path being drawn: its centre line's points so far, in mm. */
export type PathDraw = { points: readonly PlanePoint[] };

/** Terrain mode, the selected pieces in the order they were selected, and a path being drawn. */
export type TerrainView = {
  mode: boolean;
  selection: readonly EntityId[];
  drawing: PathDraw | null;
};

export const TERRAIN_OFF: TerrainView = { mode: false, selection: [], drawing: null };

/** Terrain mode and its selection: view state, kept next to the selection store (design §4). */
export type TerrainStore = {
  getTerrain(): TerrainView;
  setTerrain(view: TerrainView): void;
  /** Called when the terrain view changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: terrain-mode.toggle, terrain-mode.switch
export function createTerrainStore(initial: TerrainView = TERRAIN_OFF): TerrainStore {
  let view = initial;
  const listeners = new Set<() => void>();
  return {
    getTerrain: () => view,
    setTerrain(next) {
      if (next !== view) {
        view = next;
        for (const listener of [...listeners]) {
          listener();
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Prunes pieces that leave the game from the terrain selection; returns the unsubscribe function. */
export function followGame(terrain: TerrainStore, game: GameStore): () => void {
  const prune = () => {
    const pieceIds = new Set(game.getState().terrain.map(({ id }) => id));
    const view = terrain.getTerrain();
    const kept = view.selection.filter((id) => pieceIds.has(id));
    if (kept.length !== view.selection.length) {
      terrain.setTerrain({ ...view, selection: kept });
    }
  };
  prune();
  return game.subscribe(prune);
}
