import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandErrorCode } from "#/commands/command-result.ts";
import { branched } from "#/history.ts";
import type { GameState } from "#/model/game-state.ts";
import { playersOf } from "#/model/players.ts";
import type { Change, ChangeId, CommandChange } from "./change.ts";
import { hashPlayers } from "./state-hash.ts";

export type Entry = { id: ChangeId; command: Command };

// req: online.undo
/**
 * The game's one history: the base state, the commands that count since, the current step, and
 * `seq`, the number of the last step accepted. `states[i]` follows `i` entries.
 */
export type SharedHistory = {
  base: GameState;
  entries: readonly Entry[];
  states: readonly GameState[];
  step: number;
  seq: number;
};

export type Refusal = CommandErrorCode | "not-current" | "already-done" | "players-changed";
export type ChangeResult = { ok: true; history: SharedHistory } | { ok: false; refusal: Refusal };

export function startSharedHistory(base: GameState, seq = 0): SharedHistory {
  return { base, entries: [], states: [base], step: 0, seq };
}

export function sharedState({ states, step }: SharedHistory): GameState {
  const state = states[step];
  if (state === undefined) {
    throw new Error(`No state for step ${step}`);
  }
  return state;
}

// req: online.order
/** The next history, or why the change is refused; a refusal leaves `history` as it was. */
export function applyChange(history: SharedHistory, change: Change): ChangeResult {
  switch (change.type) {
    case "command":
      return applyCommandChange(history, change);
    case "undo":
      return applyUndo(history, change.target);
    case "redo":
      return applyRedo(history, change.target);
  }
}

// req: online.players
function applyCommandChange(history: SharedHistory, change: CommandChange): ChangeResult {
  const state = sharedState(history);
  if (change.command.type === "players.set" && change.replaces !== hashPlayers(playersOf(state))) {
    return refused("players-changed");
  }
  const result = applyCommand(state, change.command);
  if (!result.ok) {
    return refused(result.error.code);
  }
  const { entries, states, step, seq } = history;
  return accepted({
    ...history,
    entries: branched(entries, step, { id: change.id, command: change.command }),
    states: branched(states, step + 1, result.state),
    step: step + 1,
    seq: seq + 1,
  });
}

// req: online.undo
function applyUndo(history: SharedHistory, target: ChangeId): ChangeResult {
  const { entries, step, seq } = history;
  if (entries[step - 1]?.id === target) {
    return accepted({ ...history, step: step - 1, seq: seq + 1 });
  }
  return refused(entries[step]?.id === target ? "already-done" : "not-current");
}

// req: online.undo
function applyRedo(history: SharedHistory, target: ChangeId): ChangeResult {
  const { entries, step, seq } = history;
  if (entries[step]?.id === target) {
    return accepted({ ...history, step: step + 1, seq: seq + 1 });
  }
  return refused(entries[step - 1]?.id === target ? "already-done" : "not-current");
}

// req: online.undo
/** Which commands of a log of accepted changes count, and the step the history stands at. */
export function countingEntries(changes: readonly Change[]): { entries: Entry[]; step: number } {
  let entries: Entry[] = [];
  let step = 0;
  for (const change of changes) {
    if (change.type === "command") {
      entries = branched(entries, step, { id: change.id, command: change.command });
      step += 1;
    } else {
      step = change.type === "undo" ? Math.max(step - 1, 0) : Math.min(step + 1, entries.length);
    }
  }
  return { entries, step };
}

export type HistoryFrom = {
  base: GameState;
  entries: readonly Entry[];
  step: number;
  seq: number;
};

// req: online.undo
/** Replays the commands that count on `base`; the first that fails is refused. Throws on a step out of range. */
export function historyFrom({ base, entries, step, seq }: HistoryFrom): ChangeResult {
  if (step < 0 || step > entries.length) {
    throw new Error(`Step ${step} is outside the ${entries.length} commands that count`);
  }
  const states: GameState[] = [base];
  for (const { command } of entries) {
    const result = applyCommand(states[states.length - 1] ?? base, command);
    if (!result.ok) {
      return refused(result.error.code);
    }
    states.push(result.state);
  }
  return accepted({ base, entries, states, step, seq });
}

function accepted(history: SharedHistory): ChangeResult {
  return { ok: true, history };
}

function refused(refusal: Refusal): ChangeResult {
  return { ok: false, refusal };
}
