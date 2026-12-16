import { encodeGameFile } from "@wargaming/core/game-file.ts";
import type { GameStore, Replayed } from "@wargaming/core/game-store.ts";
import { isUnsaved, startHistory } from "@wargaming/core/history.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { gameFileName } from "#/logic/game-file-name.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { MeasureStore } from "#/renderer/measure-store.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";
import type { GameFiles } from "./file-io.ts";

/** The stores replacing the game resets, alongside the game itself. */
export type GameActionStores = {
  store: GameStore;
  camera: CameraStore;
  selection: SelectionStore;
  measure: MeasureStore;
};

// req: file.new-game
/** Swaps in the replayed game, then resets the camera, the selection and measure mode. */
export function replaceGame(stores: GameActionStores, replayed: Replayed): void {
  const { store, camera, selection, measure } = stores;
  store.load(replayed);
  camera.requestReset();
  selection.dispatch({ type: "cleared" });
  measure.dispatch({ type: "off" });
}

// req: file.new-game
/** A new game with an empty history at step 0, which is the saved step. */
export function newGameReplayed(initial = createNewGame()): Replayed {
  return { history: startHistory(initial), states: [initial] };
}

// req: file.new-game
export function newGame(stores: GameActionStores, initial = createNewGame()): void {
  replaceGame(stores, newGameReplayed(initial));
}

// req: file.save
/** Downloads the game file and makes the current step the saved step. */
export function saveGame(store: GameStore, files: GameFiles): void {
  const text = encodeGameFile(store.getHistory());
  store.markSaved();
  files.download(text, gameFileName(files.now()));
}

// req: file.unsaved
/** Runs `action` at once, or hands it to `askDiscard` while the game is unsaved. */
export function requestReplace(
  store: GameStore,
  action: () => void,
  askDiscard: (action: () => void) => void,
): void {
  if (isUnsaved(store.getHistory())) {
    askDiscard(action);
  } else {
    action();
  }
}
