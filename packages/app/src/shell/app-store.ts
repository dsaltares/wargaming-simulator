import { createGameStore, type GameStoreListener } from "@wargaming/core/game-store.ts";
import { startHistory } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { AppliedStore, CommandListener } from "#/renderer/applied-store.ts";

/** The app's game store: core's store, plus what the test bridge needs to watch and seed it. */
export type AppStore = AppliedStore & {
  /** Test-only: swaps in a whole game state, at step 0 of a fresh history, the way `setCamera` moves the view. */
  replace(state: GameState): void;
};

export type Listeners<T> = Set<{ call: T }>;

/** Adds `call` to `listeners`; returns the function that removes it. */
export function listen<T>(listeners: Listeners<T>, call: T): () => void {
  const entry = { call };
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
  };
}

/** Calls each of `listeners` with `args`, as they were when it began. */
export function tell<A extends unknown[]>(
  listeners: Listeners<(...args: A) => void>,
  ...args: A
): void {
  for (const { call } of [...listeners]) {
    call(...args);
  }
}

export function createAppStore(initial: GameState): AppStore {
  const game = createGameStore(initial);
  const changed: Listeners<GameStoreListener> = new Set();
  const applied: Listeners<CommandListener> = new Set();
  const notifyChanged = () => tell(changed);
  const notifyIf = (moved: boolean) => {
    if (moved) {
      notifyChanged();
    }
    return moved;
  };
  return {
    getState: () => game.getState(),
    dispatch(command) {
      const result = game.dispatch(command);
      if (result.ok) {
        notifyChanged();
        tell(applied, command);
      }
      return result;
    },
    undo: () => notifyIf(game.undo()),
    redo: () => notifyIf(game.redo()),
    getHistory: () => game.getHistory(),
    markSaved() {
      game.markSaved();
      notifyChanged();
    },
    load(replayed) {
      game.load(replayed);
      notifyChanged();
    },
    subscribe: (listener) => listen(changed, listener),
    replace(state) {
      game.load({ history: startHistory(state), states: [state] });
      notifyChanged();
    },
    onApplied: (listener) => listen(applied, listener),
    // req: online.disconnected
    canChange: () => true,
  };
}
