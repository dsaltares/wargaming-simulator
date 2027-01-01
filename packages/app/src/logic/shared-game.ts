import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Change, ChangeId } from "@wargaming/core/shared/change.ts";
import {
  applyChange,
  type HistoryFrom,
  historyFrom,
  type Refusal,
  type SharedHistory,
  sharedState,
  startSharedHistory,
} from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";

export const TAKEN_BACK_MESSAGE =
  "Someone else changed the table first. Your last change was taken back.";
export const PLAYERS_CHANGED_MESSAGE = "Someone else changed the players. Open the dialog again.";

export type Connection = "connected" | "disconnected" | "out-of-date";

/** A change of this browser that no step has confirmed yet; `seq` once the server numbered it. */
export type Pending = { change: Change; seq?: number };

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
/** `confirmed` with the pending changes on top, skipping any that fail. */
export function shownHistory({ confirmed, pending }: SharedGame): SharedHistory {
  return pending.reduce((history, { change }) => {
    const result = applyChange(history, change);
    return result.ok ? result.history : history;
  }, confirmed);
}

export function shownState(game: SharedGame): GameState {
  return sharedState(shownHistory(game));
}

// req: online.own
// req: online.once
/** Applies a change of this browser to what is shown; a resent one changes nothing. */
export function makeChange(game: SharedGame, change: Change): MadeChange {
  if (isPending(game, change.id)) {
    return { ok: true, game };
  }
  const result = applyChange(shownHistory(game), change);
  if (!result.ok) {
    return result;
  }
  return { ok: true, game: { ...game, pending: [...game.pending, { change }] } };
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
    game: withoutPending(game, id),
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

function withoutPending(game: SharedGame, id: ChangeId): SharedGame {
  return { ...game, pending: game.pending.filter(({ change }) => change.id !== id) };
}
