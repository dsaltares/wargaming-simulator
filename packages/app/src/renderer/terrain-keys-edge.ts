import type { GameStore } from "@wargaming/core/game-store.ts";
import { isDeleteKey } from "#/logic/delete-selected.ts";
import { switchTerrainMode, type TerrainModeStores } from "#/logic/terrain-mode.ts";
import { pieceTurnForKey, turnedPiece } from "#/logic/terrain-turn.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";
import { deleteSelectedPieces, selectPieces } from "./terrain-store.ts";

export type TerrainKeysOptions = TerrainModeStores & {
  store: Pick<GameStore, "dispatch" | "getState">;
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
};

// req: terrain-select.click, terrain-delete.selected
/** Escape clears the terrain selection, and Delete and Backspace delete the selected pieces. */
function onTerrainModeKey(event: KeyboardEvent, { terrain, store }: TerrainKeysOptions): void {
  if (event.key === "Escape") {
    selectPieces(terrain, { type: "cleared" });
  } else if (isDeleteKey(event.key)) {
    event.preventDefault();
    deleteSelectedPieces(terrain, store);
  }
}

// req: terrain-turn.keys
/** Q or E, by physical position, turns the only selected piece; whether the key was one of them. */
function turnPiece(event: KeyboardEvent, { terrain, store }: TerrainKeysOptions): boolean {
  const piece = turnedPiece(terrain.getTerrain().selection, store.getState());
  const turn = pieceTurnForKey({ code: event.code, shift: event.shiftKey }, piece);
  if (turn !== null) {
    store.dispatch(turn);
  }
  return turn !== null;
}

// req: terrain-mode.toggle, terrain-select.click, terrain-delete.selected, terrain-turn.keys
/**
 * T, by physical position, toggles terrain mode; in terrain mode Escape clears the selection,
 * Delete and Backspace delete it, and Q and E turn the only selected piece, on key repeat too.
 * Returns the function that removes the listener.
 */
export function attachTerrainKeys(options: TerrainKeysOptions): () => void {
  const { terrain, busy } = options;
  const onKeyDown = (event: KeyboardEvent) => {
    // A path drawing in progress keeps terrain mode on, as a drag or turn does.
    if (keyBelongsElsewhere(event) || busy() || terrain.getTerrain().drawing !== null) {
      return;
    }
    if (terrain.getTerrain().mode && turnPiece(event, options)) {
      return;
    }
    if (event.repeat) {
      return;
    }
    if (event.code === "KeyT" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      switchTerrainMode(options, !terrain.getTerrain().mode);
    } else if (terrain.getTerrain().mode) {
      onTerrainModeKey(event, options);
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
