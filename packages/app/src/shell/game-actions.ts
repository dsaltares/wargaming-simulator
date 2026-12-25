import { encodeGameFile, type ReadError, readGameFile } from "@wargaming/core/game-file.ts";
import type { GameStore, Replayed } from "@wargaming/core/game-store.ts";
import { isUnsaved, startHistory } from "@wargaming/core/history.ts";
import { gameOf } from "@wargaming/core/model/game-id.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { gameFileName } from "#/logic/game-file-name.ts";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { DiceStore } from "#/renderer/dice-store.ts";
import type { LastPlayerStore } from "#/renderer/last-player-store.ts";
import type { MeasureStore } from "#/renderer/measure-store.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";
import type { TerrainStore } from "#/renderer/terrain-store.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import type { GameFiles } from "./file-io.ts";

/** The stores replacing the game resets, alongside the game itself. */
export type GameActionStores = {
  store: GameStore;
  camera: CameraStore;
  selection: SelectionStore;
  measure: MeasureStore;
  terrain: TerrainStore;
  dice: DiceStore;
  lastPlayer: LastPlayerStore;
  terrainCard: TerrainCardStore;
};

// req: file.new-game, terrain-mode.switch, pack.dice, player.add-field, card.dialog
/**
 * Swaps in the replayed game, then resets the camera, the selection, measure and terrain modes,
 * the last player added for, the terrain card, and the dice controls when the pack changes.
 */
export function replaceGame(stores: GameActionStores, replayed: Replayed): void {
  const { store, camera, selection, measure, dice, lastPlayer, terrainCard } = stores;
  const before = gameOf(store.getState());
  store.load(replayed);
  if (gameOf(store.getState()) !== before) {
    dice.dispatch({ type: "reset" });
  }
  camera.requestReset();
  selection.dispatch({ type: "cleared" });
  measure.dispatch({ type: "off" });
  lastPlayer.clear();
  terrainCard.clear();
  switchTerrainMode(stores, { on: false });
}

// req: file.new-game
/** A new game with an empty history at step 0, which is the saved step. */
export function newGame(stores: GameActionStores, initial = createNewGame()): void {
  replaceGame(stores, { history: startHistory(initial), states: [initial] });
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

// req: file.load-errors
export function loadErrorMessage(name: string, error: ReadError): string {
  switch (error.code) {
    case "not-a-game":
      return `"${name}" isn't a saved game.`;
    case "unsupported-version":
      return `"${name}" was saved by an unsupported version.`;
    case "damaged":
      return `"${name}" is damaged: step ${error.step} can't be applied.`;
  }
}

// req: file.load, file.load-errors
/** Opens the picker and replaces the game with the file's; a bad file only shows `refuse`'s message. */
export async function loadGame(
  stores: GameActionStores,
  files: GameFiles,
  refuse: (message: string) => void,
): Promise<void> {
  const picked = await files.pick();
  if (picked === null) {
    return;
  }
  const read = readGameFile(picked.text);
  if (read.ok) {
    replaceGame(stores, read.replayed);
  } else {
    refuse(loadErrorMessage(picked.name, read.error));
  }
}
