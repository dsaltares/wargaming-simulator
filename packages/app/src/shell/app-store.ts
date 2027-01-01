import type { Command } from "@wargaming/core/commands/command.ts";
import { createGameStore, type GameStoreListener } from "@wargaming/core/game-store.ts";
import { startHistory } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { AppliedStore, CommandListener } from "#/renderer/applied-store.ts";

/** The app's game store: core's store, plus what the test bridge needs to watch and seed it. */
export type AppStore = AppliedStore & {
  /** Test-only: swaps in a whole game state, at step 0 of a fresh history, the way `setCamera` moves the view. */
  replace(state: GameState): void;
};

function addListener<T>(listeners: Set<{ call: T }>, call: T): () => void {
  const entry = { call };
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
  };
}

export function createAppStore(initial: GameState): AppStore {
  const game = createGameStore(initial);
  const changed = new Set<{ call: GameStoreListener }>();
  const applied = new Set<{ call: CommandListener }>();
  const notifyChanged = () => {
    for (const { call } of [...changed]) {
      call();
    }
  };
  const notifyIf = (moved: boolean) => {
    if (moved) {
      notifyChanged();
    }
    return moved;
  };
  const dispatch = (command: Command) => {
    const result = game.dispatch(command);
    if (result.ok) {
      notifyChanged();
      for (const { call } of [...applied]) {
        call(command);
      }
    }
    return result;
  };
  return {
    getState: () => game.getState(),
    dispatch,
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
    subscribe: (listener) => addListener(changed, listener),
    replace(state) {
      game.load({ history: startHistory(state), states: [state] });
      notifyChanged();
    },
    onApplied: (listener) => addListener(applied, listener),
    // req: online.disconnected
    canChange: () => true,
    // req: online.interrupt
    onOthersChanged: () => () => undefined,
    // req: player.dialog-save
    savePlayers({ players, imports }) {
      if (players !== null) {
        dispatch({ type: "players.set", args: players });
      }
      for (const command of imports) {
        dispatch(command);
      }
    },
  };
}
