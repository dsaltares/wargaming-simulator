import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { CannotChange, StoreResult } from "@wargaming/core/game-store.ts";
import type { History } from "@wargaming/core/history.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import type { Change, ChangeId } from "@wargaming/core/shared/change.ts";
import type { ChangeRequest } from "@wargaming/core/shared/change-request.ts";
import { type SharedHistory, sharedState } from "@wargaming/core/shared/shared-history.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { changedEntities, isNothingChanged } from "#/logic/changed-entities.ts";
import { CANNOT_CHANGE_MESSAGE } from "#/logic/connection-message.ts";
import type { PlayersSave } from "#/logic/players-form.ts";
import { type Presence, presenceLost } from "#/logic/players-list.ts";
import {
  type Connection,
  canChangeGame,
  changesToSend,
  connectionBack,
  connectionLost,
  isRolling,
  loadWholeGame,
  makeChange,
  openSharedGame,
  playersChange,
  receiveAnswer,
  receiveResult,
  receiveStep,
  redoChange,
  rerollRequest,
  type SharedGame,
  savedPlayers,
  shownHistory,
  undoChange,
  type WholeGame,
} from "#/logic/shared-game.ts";
import {
  answerOf,
  retryDelay,
  type SendAnswer,
  type TableEvent,
} from "#/logic/table-connection.ts";
import type { RollAsk, RolledListener } from "#/renderer/applied-store.ts";
import type { AppStore } from "./app-store.ts";
import { dropPreviews, receivePreview } from "./shared-previews.ts";
import {
  BROWSER_TIMERS,
  gameOf,
  isDiceCommand,
  listen,
  newTable,
  type ResultChange,
  type SharedStoreOptions,
  setGame,
  type Table,
  type Timers,
  tell,
  took,
} from "./shared-table.ts";

export {
  BROWSER_TIMERS,
  CANNOT_CHANGE_MESSAGE,
  type ResultChange,
  type SharedStoreOptions,
  type Timers,
};

/** The game store of a shared table: the app's store, plus what the page shows about the table. */
export type SharedStore = AppStore & {
  getConnection(): Connection;
  /** The game's result, or null while it is unfinished. */
  getResult(): GameResult | null;
  /** Calls `listener` with each result the server sends. */
  onResult(listener: (change: ResultChange) => void): () => void;
  /** The game's players, as the server last sent them. */
  getPresence(): Presence;
  /** Calls `listener` with each message to show. */
  onMessage(listener: (message: string) => void): () => void;
  /** Ends the connection and the timers. */
  dispose(): void;
};

// req: online.own
function shownOf(table: Table): NonNullable<Table["shown"]> {
  const game = gameOf(table);
  if (table.shown?.game !== game) {
    const history = shownHistory(game);
    const same = table.shown?.history === history;
    table.shown = {
      game,
      history,
      appHistory: same && table.shown ? table.shown.appHistory : appHistoryOf(table, history),
    };
  }
  return table.shown;
}

function appHistoryOf(table: Table, { base, entries, step }: SharedHistory): History {
  return {
    initial: base,
    commands: entries.map(({ command }) => command),
    step,
    saved: table.saved,
  };
}

// req: online.reconnect
// req: online.hash
/** Follows from the last confirmed step, or from the whole game when there is none to go on from. */
function follow(table: Table): void {
  table.stopFollow?.();
  const game = table.game;
  const lastSeq = game === undefined || game.wantsWholeGame ? undefined : game.confirmed.seq;
  let current = true;
  const stop = table.connection.follow(lastSeq, {
    started: () => current && started(table),
    event: (event) => current && received(table, event),
    ended: () => current && ended(table),
  });
  table.stopFollow = () => {
    current = false;
    stop();
  };
}

function started(table: Table): void {
  table.failedFollows = 0;
  if (table.game !== undefined) {
    setGame(table, connectionBack(table.game));
    send(table);
  }
}

// req: online.disconnected
// req: online.reconnect
// req: online.presence
// req: live.end
function ended(table: Table): void {
  table.stopFollow = undefined;
  table.presence = presenceLost(table.presence);
  dropPreviews(table.previews);
  if (table.game !== undefined) {
    setGame(table, connectionLost(table.game));
  }
  if (table.game?.connection !== "out-of-date") {
    wait(table, retryDelay(table.failedFollows++), () => follow(table));
  }
}

function wait(table: Table, ms: number, run: () => void): void {
  table.cancelTimer?.();
  table.cancelTimer = table.timers.after(ms, () => {
    table.cancelTimer = undefined;
    run();
  });
}

function received(table: Table, event: TableEvent): void {
  switch (event.type) {
    case "game":
      receivedWholeGame(table, event);
      break;
    case "step":
      receivedStep(table, event);
      break;
    case "players":
      table.presence = { players: event.players, fresh: true };
      tell(table.changed);
      break;
    case "result":
      receivedResult(table, event);
      break;
    case "preview":
      receivePreview(table.previews, event);
      break;
  }
}

// req: result.live
// req: live.end
function receivedResult(table: Table, { result, by }: ResultChange): void {
  if (result !== null) {
    dropPreviews(table.previews);
  }
  took(table, receiveResult(gameOf(table), result), { live: true });
  tell(table.results, { result, by });
}

// req: online.hash
// req: live.end
function receivedWholeGame(table: Table, whole: WholeGame): void {
  if (table.game === undefined) {
    const game = openSharedGame(whole);
    table.game = game;
    table.opened(game);
  } else {
    dropPreviews(table.previews);
    took(table, loadWholeGame(table.game, whole), { live: false });
  }
  followAgainIfWanted(table);
}

// req: online.own
// req: online.hash
// req: online.interrupt
function receivedStep(table: Table, { step, missed }: { step: Step; missed: boolean }): void {
  const before = gameOf(table);
  const own = before.pending.some(({ change }) => change.id === step.change.id);
  const update = receiveStep(before, step);
  took(table, update, { live: !missed });
  if (!own && update.game.confirmed !== before.confirmed) {
    reportOthersChanges(table, { before: before.confirmed, after: update.game.confirmed });
    if (!missed && step.change.type === "command") {
      tell(table.applied, step.change.command);
    }
  }
  if (update.game.wantsWholeGame && !before.wantsWholeGame) {
    follow(table);
  }
}

function reportOthersChanges(
  table: Table,
  { before, after }: { before: SharedHistory; after: SharedHistory },
): void {
  const changed = changedEntities(sharedState(before), sharedState(after));
  if (!isNothingChanged(changed)) {
    tell(table.othersChanged, changed);
  }
}

function followAgainIfWanted(table: Table): void {
  if (table.game?.wantsWholeGame) {
    follow(table);
  }
}

// req: online.once
// req: online.reconnect
/** One send in flight, with every change the server hasn't answered, in order, with the same IDs. */
function send(table: Table): void {
  const game = table.game;
  if (table.sending || game === undefined || !canChangeGame(game)) {
    return;
  }
  const changes = changesToSend(game);
  if (changes.length === 0) {
    return;
  }
  table.sending = true;
  table.connection.send(changes).then(
    (answers) => answered(table, changes, answers),
    () => sendFailed(table),
  );
}

function answered(
  table: Table,
  changes: readonly ChangeRequest[],
  answers: readonly SendAnswer[],
): void {
  table.sending = false;
  table.failedSends = 0;
  if (table.disposed || table.game === undefined) {
    return;
  }
  let game = table.game;
  for (const [index, change] of changes.entries()) {
    const sent = answers[index];
    if (sent !== undefined) {
      const update = receiveAnswer(game, change.id, answerOf(sent));
      took(table, update, { live: true });
      game = update.game;
    }
  }
  send(table);
}

function sendFailed(table: Table): void {
  table.sending = false;
  if (!table.disposed && table.game?.connection === "connected") {
    wait(table, retryDelay(table.failedSends++), () => send(table));
  }
}

const CANNOT_CHANGE: CannotChange = {
  ok: false,
  error: { code: "cannot-change", message: CANNOT_CHANGE_MESSAGE },
};

const DRAWN_BY_SERVER: CannotChange = {
  ok: false,
  error: { code: "cannot-change", message: "The server draws the dice: roll through roll()" },
};

// req: online.own
// req: online.draw
// req: online.disconnected
// req: result.table
function dispatch(table: Table, command: Command): StoreResult {
  if (isDiceCommand(command)) {
    return DRAWN_BY_SERVER;
  }
  const game = table.game;
  if (game === undefined || !canChangeGame(game)) {
    tell(table.messages, CANNOT_CHANGE_MESSAGE);
    return CANNOT_CHANGE;
  }
  const shown = sharedState(shownOf(table).history);
  const result = applyCommand(shown, command);
  if (!result.ok) {
    return result;
  }
  const made = makeChange(game, commandChangeOf(table, command, shown));
  if (!made.ok) {
    return CANNOT_CHANGE;
  }
  setGame(table, made.game);
  tell(table.applied, command);
  send(table);
  return { ok: true, state: sharedState(shownOf(table).history) };
}

function commandChangeOf(table: Table, command: Command, shown: GameState): Change {
  return command.type === "players.set"
    ? playersChange(table.newId(), command.args, playersOf(shown))
    : { id: table.newId(), type: "command", command };
}

// req: online.players
// req: online.disconnected
// req: result.table
function savePlayers(table: Table, save: PlayersSave): void {
  const game = table.game;
  if (game === undefined || !canChangeGame(game)) {
    tell(table.messages, CANNOT_CHANGE_MESSAGE);
    return;
  }
  const saved = savedPlayers(game, save, table.newId);
  setGame(table, saved.game, saved.messages);
  for (const command of saved.applied) {
    tell(table.applied, command);
  }
  send(table);
}

// req: online.roll-wait
// req: online.disconnected
// req: result.table
function roll(table: Table, ask: RollAsk, onRolled: RolledListener | undefined): void {
  const game = table.game;
  if (game !== undefined && isRolling(game)) {
    return;
  }
  if (game === undefined || !canChangeGame(game)) {
    tell(table.messages, CANNOT_CHANGE_MESSAGE);
    return;
  }
  const id = table.newId();
  const made = makeChange(game, rollRequestOf(game, id, ask));
  if (!made.ok) {
    return;
  }
  if (onRolled !== undefined) {
    table.rolling.set(id, onRolled);
  }
  setGame(table, made.game);
  send(table);
}

function rollRequestOf(game: SharedGame, id: ChangeId, ask: RollAsk): ChangeRequest {
  if ("which" in ask) {
    return rerollRequest(game, id, ask.which);
  }
  return { id, type: "roll", dice: [...ask.dice], target: ask.target };
}

// req: online.undo
// req: online.roll-wait
// req: result.table
function moveInHistory(table: Table, changeOf: typeof undoChange): boolean {
  const game = table.game;
  const canMove = game !== undefined && canChangeGame(game) && !isRolling(game);
  const change = canMove ? changeOf(game, table.newId()) : undefined;
  const made = game !== undefined && change !== undefined ? makeChange(game, change) : undefined;
  if (!made?.ok) {
    return false;
  }
  setGame(table, made.game);
  send(table);
  return true;
}

function dispose(table: Table): void {
  table.disposed = true;
  table.rolling.clear();
  table.stopFollow?.();
  table.cancelTimer?.();
  table.connection.close();
}

// req: online.own
function storeOf(table: Table): SharedStore {
  return {
    getState: () => sharedState(shownOf(table).history),
    dispatch: (command) => dispatch(table, command),
    undo: () => moveInHistory(table, undoChange),
    redo: () => moveInHistory(table, redoChange),
    canChange: () => table.game !== undefined && canChangeGame(table.game),
    savePlayers: (save) => savePlayers(table, save),
    roll: (ask, onRolled) => roll(table, ask, onRolled),
    isRolling: () => table.game !== undefined && isRolling(table.game),
    getHistory: () => shownOf(table).appHistory,
    markSaved() {
      table.saved = shownOf(table).history.step;
      table.shown = undefined;
      tell(table.changed);
    },
    load: () => undefined,
    replace: () => undefined,
    subscribe: (listener) => listen(table.changed, listener),
    onApplied: (listener) => listen(table.applied, listener),
    getConnection: () => gameOf(table).connection,
    getResult: () => gameOf(table).result,
    onResult: (listener) => listen(table.results, listener),
    getPresence: () => table.presence,
    onMessage: (listener) => listen(table.messages, listener),
    onOthersChanged: (listener) => listen(table.othersChanged, listener),
    othersPreviews: table.previews,
    dispose: () => dispose(table),
  };
}

// req: online.own
/**
 * Follows the game's table through `connection`, trying again until it arrives, and resolves with
 * its store. `signal` gives up before then.
 */
export function openSharedStore(options: SharedStoreOptions): Promise<SharedStore> {
  return new Promise((resolve, reject) => {
    const table = newTable(options, () => {
      options.signal?.removeEventListener("abort", giveUp);
      resolve(storeOf(table));
    });
    const giveUp = () => {
      dispose(table);
      reject(options.signal?.reason);
    };
    if (options.signal?.aborted) {
      giveUp();
      return;
    }
    options.signal?.addEventListener("abort", giveUp);
    follow(table);
  });
}
