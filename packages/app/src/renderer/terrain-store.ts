import type { GameStore } from "@wargaming/core/game-store.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { nanoid } from "nanoid";
import { addPathPoint, finishPathDraw, type PathDraw, startPathDraw } from "#/logic/path-draw.ts";
import type { TerrainView } from "#/logic/terrain-mode.ts";
import { reduceTerrainSelection, type TerrainSelectionEvent } from "#/logic/terrain-selection.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

export const TERRAIN_OFF: TerrainView = { mode: false, selection: [], drawing: null };

/** Terrain mode and its selection: view state, kept next to the selection store (design §4). */
export type TerrainStore = ReadableStore<TerrainView> & {
  setTerrain(view: TerrainView): void;
};

// req: terrain-mode.toggle, terrain-mode.switch
export function createTerrainStore(initial: TerrainView = TERRAIN_OFF): TerrainStore {
  const { read, set } = createViewStore(initial);
  return { ...read, setTerrain: set };
}

/** Prunes pieces that leave the game from the terrain selection; returns the unsubscribe function. */
export function followGame(terrain: TerrainStore, game: GameStore): () => void {
  const prune = () => {
    const pieceIds = new Set(game.getState().terrain.map(({ id }) => id));
    const view = terrain.getState();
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
  terrain: Pick<TerrainStore, "getState" | "setTerrain">,
  event: TerrainSelectionEvent,
): void {
  const view = terrain.getState();
  const selection = reduceTerrainSelection(view.selection, event);
  if (selection !== view.selection) {
    terrain.setTerrain({ ...view, selection });
  }
}

// req: terrain-select.all
/** Selects every piece of the game, in `terrain` order. */
export function selectAllPieces(
  terrain: Pick<TerrainStore, "getState" | "setTerrain">,
  game: Pick<GameStore, "getState">,
): void {
  selectPieces(terrain, { type: "all", pieceIds: game.getState().terrain.map(({ id }) => id) });
}

// req: terrain-delete.selected
/** Applies one `terrain.remove` naming every selected piece; pruning then empties the selection. */
export function deleteSelectedPieces(
  terrain: Pick<TerrainStore, "getState">,
  game: Pick<GameStore, "dispatch">,
): void {
  const terrainIds = [...terrain.getState().selection];
  if (terrainIds.length > 0) {
    game.dispatch({ type: "terrain.remove", args: { terrainIds } });
  }
}

type DrawingStores = {
  terrain: Pick<TerrainStore, "getState" | "setTerrain">;
  store: Pick<GameStore, "dispatch" | "getState">;
};

// req: gallery.path
/** Starts drawing a path of the kind and width, in place of any drawing in progress. */
export function startDrawing(
  terrain: Pick<TerrainStore, "getState" | "setTerrain">,
  kind: TerrainKind,
  width: number,
): void {
  terrain.setTerrain({ ...terrain.getState(), drawing: startPathDraw(kind, width) });
}

/** Replaces the drawing in progress by `change` of it; nothing while none is drawn. */
export function changeDrawing(
  terrain: Pick<TerrainStore, "getState" | "setTerrain">,
  change: (drawing: PathDraw) => PathDraw | null,
): void {
  const view = terrain.getState();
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
  const { drawing } = terrain.getState();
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
    terrain.setTerrain({ ...terrain.getState(), selection: [piece.id], drawing: null });
  }
}

/** Whether the left button picks and drags pieces: terrain mode on, no path being drawn. */
export function piecesLive(terrain: TerrainStore): boolean {
  const { mode, drawing } = terrain.getState();
  return mode && drawing === null;
}
