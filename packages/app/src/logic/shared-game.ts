import type { Command } from "@wargaming/core/commands/command.ts";
import type { PlayersSet } from "@wargaming/core/commands/players-set.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Player } from "@wargaming/core/model/players.ts";
import type { Change, ChangeId, CommandChange } from "@wargaming/core/shared/change.ts";
import {
  applyChange,
  type HistoryFrom,
  historyFrom,
  type Refusal,
  type SharedHistory,
  sharedState,
  startSharedHistory,
} from "@wargaming/core/shared/shared-history.ts";
import { hashPlayers, hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import type { PlayersSave } from "./players-form.ts";

export const TAKEN_BACK_MESSAGE =
  "Someone else changed the table first. Your last change was taken back.";
export const PLAYERS_CHANGED_MESSAGE = "Someone else changed the players. Open the dialog again.";

export type Connection = "connected" | "disconnected" | "out-of-date";

/**
 * A change of this browser that no step has confirmed yet; `seq` once the server numbered it.
 * `after` is a `players.set` it came with: it is sent once the server accepts that, and dropped
 * when it refuses it.
 */
export type Pending = { change: Change; seq?: number; after?: ChangeId };

/** What the server sends when a table follows a game from the start. */
export type WholeGame = HistoryFrom & { hash: string };

export type Answer = { accepted: true; seq: number } | { accepted: false; refusal: Refusal };

/**
 * `confirmed` is the server's history as far as the steps received; `wantsWholeGame` once a step
 * didn't fit it, until the whole game is loaded again.
 */
export type SharedGame = {
  confirmed: SharedHistory;
  pending: readonly Pending[];
  connection: Connection;
  wantsWholeGame: boolean;
};

export type SharedUpdate = { game: SharedGame; messages: string[] };

/** A save of the players as shown: the commands applied, in order, and its message. */
export type SavedPlayers = SharedUpdate & { applied: Command[] };

export type MadeChange = { ok: true; game: SharedGame } | { ok: false; refusal: Refusal };

// req: online.hash
export function openSharedGame(whole: WholeGame): SharedGame {
  const loaded = matchingHistory(whole);
  return {
    confirmed: loaded ?? startSharedHistory(whole.base, whole.seq),
    pending: [],
    connection: "connected",
    wantsWholeGame: loaded === undefined,
  };
}

// req: online.hash
/** Keeps the pending changes that the server hasn't numbered within the whole game. */
export function loadWholeGame(game: SharedGame, whole: WholeGame): SharedGame {
  const loaded = matchingHistory(whole);
  if (loaded === undefined) {
    return game.wantsWholeGame ? outOfDate(game) : { ...game, wantsWholeGame: true };
  }
  const pending = game.pending.filter(({ seq }) => seq === undefined || seq > whole.seq);
  return { ...game, confirmed: loaded, pending, wantsWholeGame: false };
}

function matchingHistory(whole: WholeGame): SharedHistory | undefined {
  const result = historyFrom(whole);
  if (!result.ok || hashState(sharedState(result.history)) !== whole.hash) {
    return undefined;
  }
  return result.history;
}

function outOfDate(game: SharedGame): SharedGame {
  return { ...game, connection: "out-of-date", wantsWholeGame: false };
}

// req: online.own
// req: online.players
/** `confirmed` with the pending changes on top, skipping any that fail and those that came with them. */
export function shownHistory({ confirmed, pending }: SharedGame): SharedHistory {
  const skipped = new Set<ChangeId>();
  return pending.reduce((history, { change, after }) => {
    const result =
      after !== undefined && skipped.has(after) ? undefined : applyChange(history, change);
    if (result?.ok) {
      return result.history;
    }
    skipped.add(change.id);
    return history;
  }, confirmed);
}

export function shownState(game: SharedGame): GameState {
  return sharedState(shownHistory(game));
}

// req: online.own
// req: online.once
// req: online.players
/**
 * Applies a change of this browser to what is shown; a resent one changes nothing. `after` is the
 * `players.set` it comes with.
 */
export function makeChange(game: SharedGame, change: Change, after?: ChangeId): MadeChange {
  if (isPending(game, change.id)) {
    return { ok: true, game };
  }
  const result = applyChange(shownHistory(game), change);
  if (!result.ok) {
    return result;
  }
  const made: Pending = after === undefined ? { change } : { change, after };
  return { ok: true, game: { ...game, pending: [...game.pending, made] } };
}

// req: online.players
/** A `players.set` of the players `shown` to its sender. */
export function playersChange(
  id: ChangeId,
  args: PlayersSet["args"],
  shown: readonly Player[],
): CommandChange {
  return {
    id,
    type: "command",
    command: { type: "players.set", args },
    replaces: hashPlayers(shown),
  };
}

// req: online.players
/**
 * A save's `players.set` first, refused with the message when the players are no longer `shown`;
 * its imports after it, sent once the server accepts it.
 */
export function savedPlayers(
  game: SharedGame,
  { shown, players, imports }: PlayersSave,
  newId: () => ChangeId,
): SavedPlayers {
  const set = players === null ? undefined : playersChange(newId(), players, shown);
  const first: MadeChange = set === undefined ? { ok: true, game } : makeChange(game, set);
  if (!first.ok) {
    const messages = first.refusal === "players-changed" ? [PLAYERS_CHANGED_MESSAGE] : [];
    return { game, messages, applied: [] };
  }
  let saved = first.game;
  const applied = set === undefined ? [] : [set.command];
  for (const command of imports) {
    const next = makeChange(saved, { id: newId(), type: "command", command }, set?.id);
    if (next.ok) {
      saved = next.game;
      applied.push(command);
    }
  }
  return { game: saved, messages: [], applied };
}

// req: online.once
// req: online.players
/** The changes to send, in order, up to the first that waits for the answer to its `players.set`. */
export function changesToSend({ pending }: SharedGame): Change[] {
  const unanswered = new Set(
    pending.filter(({ seq }) => seq === undefined).map(({ change }) => change.id),
  );
  const waiting = pending.findIndex(({ after }) => after !== undefined && unanswered.has(after));
  return pending
    .slice(0, waiting === -1 ? undefined : waiting)
    .filter(({ seq }) => seq === undefined)
    .map(({ change }) => change);
}

// req: online.undo
/** The undo of the command before what is shown, or nothing to undo. */
export function undoChange(game: SharedGame, id: ChangeId): Change | undefined {
  const { entries, step } = shownHistory(game);
  const target = entries[step - 1]?.id;
  return target === undefined ? undefined : { id, type: "undo", target };
}

// req: online.undo
/** The redo of the command after what is shown, or nothing to redo. */
export function redoChange(game: SharedGame, id: ChangeId): Change | undefined {
  const { entries, step } = shownHistory(game);
  const target = entries[step]?.id;
  return target === undefined ? undefined : { id, type: "redo", target };
}

// req: online.own
// req: online.players
/** The server's answer to a change: a refusal takes it back, with its message once. */
export function receiveAnswer(game: SharedGame, id: ChangeId, answer: Answer): SharedUpdate {
  if (!isPending(game, id)) {
    return { game, messages: [] };
  }
  if (answer.accepted && answer.seq <= game.confirmed.seq) {
    return { game: withoutPending(game, id), messages: [] };
  }
  if (answer.accepted) {
    const pending = game.pending.map((item) =>
      item.change.id === id ? { ...item, seq: answer.seq } : item,
    );
    return { game: { ...game, pending }, messages: [] };
  }
  const message = refusalMessage(answer.refusal);
  return {
    game: withoutRefused(game, id),
    messages: message === undefined ? [] : [message],
  };
}

function refusalMessage(refusal: Refusal): string | undefined {
  if (refusal === "already-done") {
    return undefined;
  }
  return refusal === "players-changed" ? PLAYERS_CHANGED_MESSAGE : TAKEN_BACK_MESSAGE;
}

// req: online.own
// req: online.hash
/** A step from the server; one that doesn't fit `confirmed` asks for the whole game. */
export function receiveStep(game: SharedGame, step: Step): SharedUpdate {
  const { confirmed, wantsWholeGame, connection } = game;
  if (wantsWholeGame || connection === "out-of-date" || step.seq <= confirmed.seq) {
    return { game, messages: [] };
  }
  const result = step.seq === confirmed.seq + 1 ? applyChange(confirmed, step.change) : undefined;
  if (!result?.ok || hashState(sharedState(result.history)) !== step.hash) {
    return { game: { ...game, wantsWholeGame: true }, messages: [] };
  }
  const own = isPending(game, step.change.id);
  return {
    game: { ...withoutPending(game, step.change.id), confirmed: result.history },
    messages: own ? [] : othersMessages(step),
  };
}

// req: online.undo
function othersMessages({ change, by }: Step): string[] {
  if (change.type === "undo") {
    return [`${by} undid a change`];
  }
  return change.type === "redo" ? [`${by} redid a change`] : [];
}

export function connectionLost(game: SharedGame): SharedGame {
  return game.connection === "connected" ? { ...game, connection: "disconnected" } : game;
}

export function connectionBack(game: SharedGame): SharedGame {
  return game.connection === "disconnected" ? { ...game, connection: "connected" } : game;
}

function isPending({ pending }: SharedGame, id: ChangeId): boolean {
  return pending.some(({ change }) => change.id === id);
}

// req: online.players
function withoutRefused(game: SharedGame, id: ChangeId): SharedGame {
  const pending = game.pending.filter(({ change, after }) => change.id !== id && after !== id);
  return { ...game, pending };
}

function withoutPending(game: SharedGame, id: ChangeId): SharedGame {
  return { ...game, pending: game.pending.filter(({ change }) => change.id !== id) };
}
