import { encodeAutosave, readAutosave } from "@wargaming/core/game-file.ts";
import type { GameStore, Replayed } from "@wargaming/core/game-store.ts";
import { startHistory } from "@wargaming/core/history.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { readStored, writeStored } from "#/logic/browser-storage.ts";
import { type AppStore, createAppStore } from "./app-store.ts";

export const AUTOSAVE_KEY = "wargaming.game";
export const STORAGE_FULL_MESSAGE = "The game couldn't be autosaved: browser storage is full.";
export const RESTORE_FAILED_MESSAGE =
  "The autosaved game couldn't be restored. A new game was started.";

/** The part of `localStorage` the autosave uses; browser tests pass a fake. */
export type AutosaveStorage = Pick<Storage, "getItem" | "setItem">;

export type Restored = { replayed: Replayed; message?: string };

function newGameReplayed(): Replayed {
  const initial = createNewGame();
  return { history: startHistory(initial), states: [initial] };
}

// req: autosave.restore
/** The autosaved game; a new game when there is none, with a message when it can't be read. */
export function restoreAutosave(storage: AutosaveStorage): Restored {
  const text = readStored(() => storage, AUTOSAVE_KEY);
  if (text === null) {
    return { replayed: newGameReplayed() };
  }
  const read = readAutosave(text);
  return read.ok
    ? { replayed: read.replayed }
    : { replayed: newGameReplayed(), message: RESTORE_FAILED_MESSAGE };
}

// req: autosave.restore
/** The app store for the page: the autosaved game, or a new one, and the message to show. */
export function storeFromAutosave(storage: AutosaveStorage): { store: AppStore; message?: string } {
  const { replayed, message } = restoreAutosave(storage);
  const store = createAppStore(replayed.history.initial);
  store.load(replayed);
  return { store, message };
}

// req: autosave.write
/** Writes the autosave on every change to the store; a failing write warns once. */
export function attachAutosave(
  store: GameStore,
  storage: AutosaveStorage,
  warn: (message: string) => void,
): () => void {
  let warned = false;
  return store.subscribe(() => {
    const saved = writeStored(() => storage, AUTOSAVE_KEY, encodeAutosave(store.getHistory()));
    if (!saved && !warned) {
      warned = true;
      warn(STORAGE_FULL_MESSAGE);
    }
  });
}
