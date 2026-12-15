import { applyCommand } from "./apply-command.ts";
import type { Command } from "./commands/command.ts";
import type { CommandResult } from "./commands/command-result.ts";
import type { GameState } from "./model/game-state.ts";

export type GameStoreListener = () => void;

export type GameStore = {
  getState(): GameState;
  /** Applies the command; on success the state is replaced and subscribers are notified. */
  dispatch(command: Command): CommandResult;
  /** Calls `listener` after every successful dispatch. Returns the unsubscribe function. */
  subscribe(listener: GameStoreListener): () => void;
};

// req: state.commands
/** The single place the game state changes: every change is a dispatched command. */
export function createGameStore(initial: GameState): GameStore {
  let state = initial;
  const listeners = new Set<GameStoreListener>();
  return {
    getState: () => state,
    dispatch(command) {
      const result = applyCommand(state, command);
      if (result.ok) {
        state = result.state;
        for (const listener of [...listeners]) {
          listener();
        }
      }
      return result;
    },
    subscribe(listener) {
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
  };
}
