import type { Command } from "./commands/command.ts";
import type { GameState } from "./model/game-state.ts";

// req: history.record
/**
 * The starting state, the commands applied since, and the current step: how many of them make up
 * the shown state. `saved` is the saved step, or `null` once `history.branch` dropped it.
 */
export type History = {
  initial: GameState;
  commands: readonly Command[];
  step: number;
  saved: number | null;
};

export function startHistory(initial: GameState): History {
  return { initial, commands: [], step: 0, saved: 0 };
}

// req: history.record
// req: history.branch
export function record(history: History, command: Command): History {
  const { commands, step, saved } = history;
  return {
    ...history,
    commands: branched(commands, step, command),
    step: step + 1,
    saved: saved !== null && saved > step ? null : saved,
  };
}

// req: history.branch
/** The first `step` items, then `item`: what follows the current step is dropped. */
export function branched<T>(items: readonly T[], step: number, item: T): T[] {
  return [...items.slice(0, step), item];
}

export function canUndo(history: History): boolean {
  return history.step > 0;
}

export function canRedo(history: History): boolean {
  return history.step < history.commands.length;
}

// req: history.undo
export function undo(history: History): History {
  return canUndo(history) ? { ...history, step: history.step - 1 } : history;
}

// req: history.redo
export function redo(history: History): History {
  return canRedo(history) ? { ...history, step: history.step + 1 } : history;
}

// req: file.unsaved
export function markSaved(history: History): History {
  return { ...history, saved: history.step };
}

// req: file.unsaved
export function isUnsaved(history: History): boolean {
  return history.saved !== history.step;
}
