import type { Command } from "@wargaming/core/commands/command.ts";
import type { PlayersSet } from "@wargaming/core/commands/players-set.ts";
import type { RerollWhich } from "@wargaming/core/model/dice.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Player } from "@wargaming/core/model/players.ts";
import type { Change, ChangeId, CommandChange } from "@wargaming/core/shared/change.ts";
import type {
  ChangeRequest,
  RerollRequest,
  RollRequest,
} from "@wargaming/core/shared/change-request.ts";
import {
  applyChange,
  type HistoryFrom,
  historyFrom,
  type Refusal,
  type SharedHistory,
  sharedState,
  startSharedHistory,
} from "@wargaming/core/shared/shared-history.ts";
import { hashPlayers, hashRolls, hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import type { PlayersSave } from "./players-form.ts";
import { resultText } from "./result-text.ts";

export const TAKEN_BACK_MESSAGE =
  "Someone else changed the table first. Your last change was taken back.";
export const PLAYERS_CHANGED_MESSAGE = "Someone else changed the players. Open the dialog again.";
export const ROLLS_CHANGED_MESSAGE = "Someone else rolled first. Nothing was rerolled.";

export type Connection = "connected" | "disconnected" | "out-of-date";

/**
 * A change not yet confirmed by a step; `seq` once numbered, `after` the players.set it waits for.
 * A roll or reroll stays a request until its dice arrive.
 */
export type Pending = { change: ChangeRequest; seq?: number; after?: ChangeId };

type DiceRequest = RollRequest | RerollRequest;

/** What the server sends when a table follows a game from the start. */
export type WholeGame = HistoryFrom & { hash: string };

/** `command` is what the server drew for a roll or reroll. */
export type Answer =
  { accepted: true; seq: number; command?: Command } | { accepted: false; refusal: Refusal };

/**
 * `confirmed` is the server's history as far as the steps received; `wantsWholeGame` once a step
 * didn't fit it, until the whole game is loaded again. `result` while the game is finished.
 */
export type SharedGame = {
  confirmed: SharedHistory;
  pending: readonly Pending[];
  connection: Connection;
  wantsWholeGame: boolean;
  result: GameResult | null;
};

/** The dice command drawn for one's own roll or reroll `id`. */
export type Rolled = { id: ChangeId; command: Command };

/** `rolled` once for each of one's own rolls, when it is over. */
export type SharedUpdate = { game: SharedGame; messages: string[]; rolled?: Rolled };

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
    result: null,
  };
}

// req: online.hash
// req: online.roll-wait
/**
 * Keeps the pending changes that the server hasn't numbered within the whole game; a roll it
 * holds is over.
 */
export function loadWholeGame(game: SharedGame, whole: WholeGame): SharedUpdate {
  const loaded = matchingHistory(whole);
  if (loaded === undefined) {
    const next = game.wantsWholeGame ? outOfDate(game) : { ...game, wantsWholeGame: true };
    return { game: next, messages: [] };
  }
  const held = new Map(whole.entries.map((entry) => [entry.id, entry.command]));
  const isHeld = ({ change, seq }: Pending) =>
    (seq !== undefined && seq <= whole.seq) || (isDiceRequest(change) && held.has(change.id));
  const pending = game.pending.filter((item) => !isHeld(item));
  const rolled = game.pending
    .filter((item) => isHeld(item) && isDiceRequest(item.change))
    .map(({ change }) => rolledOf(change.id, held.get(change.id)))
    .find((item) => item !== undefined);
  const next = { ...game, confirmed: loaded, pending, wantsWholeGame: false };
  return withRolled({ game: next, messages: [] }, rolled);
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
    if (isDiceRequest(change)) {
      return history;
    }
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
export function makeChange(game: SharedGame, change: ChangeRequest, after?: ChangeId): MadeChange {
  if (isPending(game, change.id)) {
    return { ok: true, game };
  }
  const result = isDiceRequest(change) ? undefined : applyChange(shownHistory(game), change);
  if (result !== undefined && !result.ok) {
    return result;
  }
  const made: Pending = after === undefined ? { change } : { change, after };
  return { ok: true, game: { ...game, pending: [...game.pending, made] } };
}

// req: online.reroll
/** A reroll of the rolls shown when it is asked for. */
export function rerollRequest(game: SharedGame, id: ChangeId, which: RerollWhich): RerollRequest {
  return { id, type: "reroll", which, replaces: hashRolls(shownState(game).rolls) };
}

// req: online.roll-wait
/** Whether one's own roll or reroll is on its way. */
export function isRolling({ pending }: SharedGame): boolean {
  return pending.some(({ change }) => isDiceRequest(change));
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
export function changesToSend({ pending }: SharedGame): ChangeRequest[] {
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
// req: online.roll-wait
/**
 * The server's answer to a change: a refusal takes it back, with its message once. A roll's answer
 * with its dice ends it, and shows it until its step arrives.
 */
export function receiveAnswer(game: SharedGame, id: ChangeId, answer: Answer): SharedUpdate {
  const item = game.pending.find(({ change }) => change.id === id);
  if (item === undefined) {
    return { game, messages: [] };
  }
  if (!answer.accepted) {
    const message = refusalMessage(answer.refusal);
    return { game: withoutRefused(game, id), messages: message === undefined ? [] : [message] };
  }
  const rolled = isDiceRequest(item.change) ? rolledOf(id, answer.command) : undefined;
  if (answer.seq <= game.confirmed.seq) {
    return withRolled({ game: withoutPending(game, id), messages: [] }, rolled);
  }
  const numbered: Pending =
    rolled === undefined
      ? { ...item, seq: answer.seq }
      : { change: { id, type: "command", command: rolled.command }, seq: answer.seq };
  const pending = game.pending.map((other) => (other === item ? numbered : other));
  return withRolled({ game: { ...game, pending }, messages: [] }, rolled);
}

// req: online.reroll
function refusalMessage(refusal: Refusal): string | undefined {
  switch (refusal) {
    case "already-done":
      return undefined;
    case "players-changed":
      return PLAYERS_CHANGED_MESSAGE;
    case "rolls-changed":
      return ROLLS_CHANGED_MESSAGE;
    default:
      return TAKEN_BACK_MESSAGE;
  }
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
  const own = game.pending.find(({ change }) => change.id === step.change.id);
  const rolled =
    own !== undefined && isDiceRequest(own.change) && step.change.type === "command"
      ? rolledOf(step.change.id, step.change.command)
      : undefined;
  return withRolled(
    {
      game: { ...withoutPending(game, step.change.id), confirmed: result.history },
      messages: own === undefined ? othersMessages(step) : [],
    },
    rolled,
  );
}

// req: online.undo
function othersMessages({ change, by }: Step): string[] {
  if (change.type === "undo") {
    return [`${by} undid a change`];
  }
  return change.type === "redo" ? [`${by} redid a change`] : [];
}

// req: online.disconnected
// req: result.table
/** Whether the table can be changed now: connected, and the game not finished. */
export function canChangeGame({ connection, result }: SharedGame): boolean {
  return connection === "connected" && result === null;
}

// req: result.live
/**
 * The game's result as the server sent it. Finishing takes back the changes not yet numbered, with
 * the message of `online.own` once; numbered ones are steps already.
 */
export function receiveResult(game: SharedGame, result: GameResult | null): SharedUpdate {
  if (result === null) {
    return { game: { ...game, result }, messages: [] };
  }
  const pending = game.pending.filter(({ seq }) => seq !== undefined);
  const messages = pending.length < game.pending.length ? [TAKEN_BACK_MESSAGE] : [];
  return { game: { ...game, result, pending }, messages };
}

// req: result.live
/** What the other players see when `by` finishes or reopens the game; nothing for `me` or the server. */
export function resultMessage(
  result: GameResult | null,
  by: string | null,
  me: string,
): string | undefined {
  if (by === null || by === me) {
    return undefined;
  }
  return result === null
    ? `${by} reopened the game`
    : `${by} finished the game: ${resultText(result)}`;
}

export function connectionLost(game: SharedGame): SharedGame {
  return game.connection === "connected" ? { ...game, connection: "disconnected" } : game;
}

export function connectionBack(game: SharedGame): SharedGame {
  return game.connection === "disconnected" ? { ...game, connection: "connected" } : game;
}

function isDiceRequest(change: ChangeRequest): change is DiceRequest {
  return change.type === "roll" || change.type === "reroll";
}

function rolledOf(id: ChangeId, command: Command | undefined): Rolled | undefined {
  return command === undefined ? undefined : { id, command };
}

function withRolled(update: SharedUpdate, rolled: Rolled | undefined): SharedUpdate {
  return rolled === undefined ? update : { ...update, rolled };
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
