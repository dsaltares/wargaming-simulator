import type { GameStore } from "@wargaming/core/game-store.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { nanoid } from "nanoid";
import { addPathPoint, finishPathDraw, type PathDraw, startPathDraw } from "#/logic/path-draw.ts";
import { reduceTerrainSelection, type TerrainSelectionEvent } from "#/logic/terrain-selection.ts";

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

// req: terrain-select.click
/** Applies a selection event to the terrain selection, notifying only on a change. */
export function selectPieces(
  terrain: Pick<TerrainStore, "getTerrain" | "setTerrain">,
  event: TerrainSelectionEvent,
): void {
  const view = terrain.getTerrain();
  const selection = reduceTerrainSelection(view.selection, event);
  if (selection !== view.selection) {
    terrain.setTerrain({ ...view, selection });
  }
}

// req: terrain-select.all
/** Selects every piece of the game, in `terrain` order. */
export function selectAllPieces(
  terrain: Pick<TerrainStore, "getTerrain" | "setTerrain">,
  game: Pick<GameStore, "getState">,
): void {
  selectPieces(terrain, { type: "all", pieceIds: game.getState().terrain.map(({ id }) => id) });
}

// req: terrain-delete.selected
/** Applies one `terrain.remove` naming every selected piece; pruning then empties the selection. */
export function deleteSelectedPieces(
  terrain: Pick<TerrainStore, "getTerrain">,
  game: Pick<GameStore, "dispatch">,
): void {
  const terrainIds = [...terrain.getTerrain().selection];
  if (terrainIds.length > 0) {
    game.dispatch({ type: "terrain.remove", args: { terrainIds } });
  }
}

type DrawingStores = {
  terrain: Pick<TerrainStore, "getTerrain" | "setTerrain">;
  store: Pick<GameStore, "dispatch" | "getState">;
};

// req: gallery.path
/** Starts drawing a path of the kind and width, in place of any drawing in progress. */
export function startDrawing(
  terrain: Pick<TerrainStore, "getTerrain" | "setTerrain">,
  kind: TerrainKind,
  width: number,
): void {
  terrain.setTerrain({ ...terrain.getTerrain(), drawing: startPathDraw(kind, width) });
}

/** Replaces the drawing in progress by `change` of it; nothing while none is drawn. */
export function changeDrawing(
  terrain: Pick<TerrainStore, "getTerrain" | "setTerrain">,
  change: (drawing: PathDraw) => PathDraw | null,
): void {
  const view = terrain.getTerrain();
  if (view.drawing === null) {
    return;
  }
  const drawing = change(view.drawing);
  if (drawing !== view.drawing) {
    terrain.setTerrain({ ...view, drawing });
  }
}

// req: path-draw.points
export function addDrawnPoint({ terrain, store }: DrawingStores, at: PlanePoint): void {
  changeDrawing(terrain, (drawing) => addPathPoint(drawing, at, store.getState().table));
}

// req: path-draw.finish
/**
 * Adds the path drawn so far with one `terrain.add`, facing 0, with a new ID, and makes it the
 * only selected piece; nothing under 2 points.
 */
export function finishDrawing(
  { terrain, store }: DrawingStores,
  newId: () => EntityId = nanoid,
): void {
  const { drawing } = terrain.getTerrain();
  const finished = drawing === null ? null : finishPathDraw(drawing);
  if (drawing === null || finished === null) {
    return;
  }
  const { kind, width } = drawing;
  const { position, points } = finished;
  const size = { type: "path" as const, width, points };
  const piece = { id: newId(), kind, position, facing: 0, size };
  const result = store.dispatch({ type: "terrain.add", args: { piece } });
  if (result.ok) {
    terrain.setTerrain({ ...terrain.getTerrain(), selection: [piece.id], drawing: null });
  }
}
