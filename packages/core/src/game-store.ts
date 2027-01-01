import { applyCommand } from "./apply-command.ts";
import type { Command } from "./commands/command.ts";
import type { CommandResult } from "./commands/command-result.ts";
import type { History } from "./history.ts";
import * as historyOps from "./history.ts";
import type { GameState } from "./model/game-state.ts";

export type GameStoreListener = () => void;

/** A history with the state after each of its commands: `states[i]` follows `i` commands. */
export type Replayed = { history: History; states: readonly GameState[] };

/** Why a store applied nothing for a reason of its own, not the command's: a shared table without a connection. */
export type CannotChange = { ok: false; error: { code: "cannot-change"; message: string } };

export type StoreResult = CommandResult | CannotChange;

export type GameStore = {
  getState(): GameState;
  /** Applies the command; on success it is recorded, the state replaced and subscribers notified. */
  dispatch(command: Command): StoreResult;
  /** Steps back one command; false, and no notification, when at step 0. */
  undo(): boolean;
  /** Steps forward one command; false, and no notification, when at the last step. */
  redo(): boolean;
  getHistory(): History;
  markSaved(): void;
  /** Replaces the whole game with a replayed history, shown at its step. */
  load(replayed: Replayed): void;
  /** Calls `listener` after every change to the state or history. Returns the unsubscribe function. */
  subscribe(listener: GameStoreListener): () => void;
};

/** Core's own store, which only ever fails for the command's reasons. */
export type CommandStore = Omit<GameStore, "dispatch"> & {
  dispatch(command: Command): CommandResult;
};

function shownState({ history, states }: Replayed): GameState {
  const state = states[history.step];
  if (state === undefined) {
    throw new Error(`No state for step ${history.step}`);
  }
  return state;
}

function replayedFromDispatch(game: Replayed, command: Command, state: GameState): Replayed {
  return {
    history: historyOps.record(game.history, command),
    states: [...game.states.slice(0, game.history.step + 1), state],
  };
}

// req: state.commands
/** The single place the game changes: dispatched commands, and undo and redo between their states. */
export function createGameStore(initial: GameState): CommandStore {
  let game: Replayed = { history: historyOps.startHistory(initial), states: [initial] };
  const listeners = new Set<GameStoreListener>();
  const replace = (next: Replayed) => {
    game = next;
    for (const listener of [...listeners]) {
      listener();
    }
  };
  // req: history.undo
  // req: history.redo
  // req: state.commands
  const moveTo = (history: History) => {
    if (history === game.history) {
      return false;
    }
    replace({ ...game, history });
    return true;
  };
  return {
    getState: () => shownState(game),
    // req: history.record
    dispatch(command) {
      const result = applyCommand(shownState(game), command);
      if (result.ok) {
        replace(replayedFromDispatch(game, command, result.state));
      }
      return result;
    },
    undo: () => moveTo(historyOps.undo(game.history)),
    redo: () => moveTo(historyOps.redo(game.history)),
    getHistory: () => game.history,
    markSaved: () => replace({ ...game, history: historyOps.markSaved(game.history) }),
    load: replace,
    subscribe(listener) {
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
  };
}
