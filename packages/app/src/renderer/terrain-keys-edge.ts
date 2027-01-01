import { isDeleteKey } from "#/logic/delete-selected.ts";
import { removeLastPathPoint } from "#/logic/path-draw.ts";
import { switchTerrainMode, type TerrainModeStores } from "#/logic/terrain-mode.ts";
import { pieceTurnForKey, turnedPiece } from "#/logic/terrain-turn.ts";
import type { AppliedStore } from "./applied-store.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";
import {
  changeDrawing,
  deleteSelectedPieces,
  finishDrawing,
  selectPieces,
} from "./terrain-store.ts";

export type TerrainKeysOptions = TerrainModeStores & {
  /** Delete, Backspace, Q and E do nothing while the game can't be changed. */
  store: Pick<AppliedStore, "dispatch" | "getState" | "canChange">;
  /** Whether a drag, turn or path drawing is in progress: keys then belong to it. */
  busy: () => boolean;
};

// req: terrain-select.click, terrain-delete.selected, online.disconnected
/** Escape clears the terrain selection, and Delete and Backspace delete the selected pieces. */
function onTerrainModeKey(event: KeyboardEvent, { terrain, store }: TerrainKeysOptions): void {
  if (event.key === "Escape") {
    selectPieces(terrain, { type: "cleared" });
  } else if (isDeleteKey(event.key) && store.canChange()) {
    event.preventDefault();
    deleteSelectedPieces(terrain, store);
  }
}

// req: path-draw.points, path-draw.finish
/** While a path is drawn, Enter finishes it, Backspace removes its last point and Escape cancels it. */
function onDrawingKey(event: KeyboardEvent, options: TerrainKeysOptions): void {
  if (event.key === "Enter") {
    finishDrawing(options);
  } else if (event.key === "Backspace") {
    event.preventDefault();
    changeDrawing(options.terrain, removeLastPathPoint);
  } else if (event.key === "Escape") {
    changeDrawing(options.terrain, () => null);
  }
}

/** Whether the key belongs elsewhere or to the path being drawn, which then handles it. */
function keyTaken(event: KeyboardEvent, options: TerrainKeysOptions): boolean {
  if (keyBelongsElsewhere(event)) {
    return true;
  }
  const drawing = options.terrain.getState().drawing !== null;
  if (drawing) {
    onDrawingKey(event, options);
  }
  return drawing;
}

// req: terrain-turn.keys, online.disconnected
/** Q or E, by physical position, turns the only selected piece; whether the key was one of them. */
function turnPiece(event: KeyboardEvent, { terrain, store }: TerrainKeysOptions): boolean {
  const piece = turnedPiece(terrain.getState().selection, store.getState());
  const turn = pieceTurnForKey({ code: event.code, shift: event.shiftKey }, piece);
  if (turn !== null && store.canChange()) {
    store.dispatch(turn);
  }
  return turn !== null;
}

// req: terrain-mode.toggle
function isToggleKey(event: KeyboardEvent): boolean {
  return event.code === "KeyT" && !event.ctrlKey && !event.metaKey && !event.altKey;
}

function onFirstPress(
  event: KeyboardEvent,
  options: TerrainKeysOptions,
  { mode }: { mode: boolean },
): void {
  if (isToggleKey(event)) {
    switchTerrainMode(options, { on: !mode });
  } else if (mode) {
    onTerrainModeKey(event, options);
  }
}

// req: terrain-mode.toggle, terrain-select.click, terrain-delete.selected, terrain-turn.keys
// req: path-draw.points, path-draw.finish
/**
 * T, by physical position, toggles terrain mode; in terrain mode Escape clears the selection,
 * Delete and Backspace delete it, and Q and E turn the only selected piece, on key repeat too.
 * While a path is drawn only its keys work. Returns the function that removes the listener.
 */
export function attachTerrainKeys(options: TerrainKeysOptions): () => void {
  const { terrain, busy } = options;
  const onKeyDown = (event: KeyboardEvent) => {
    if (keyTaken(event, options) || busy()) {
      return;
    }
    const { mode } = terrain.getState();
    const turned = mode && turnPiece(event, options);
    if (!turned && !event.repeat) {
      onFirstPress(event, options, { mode });
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
