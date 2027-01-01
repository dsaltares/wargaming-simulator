import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { CannotChange, GameStoreListener, StoreResult } from "@wargaming/core/game-store.ts";
import type { History } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import type { Change } from "@wargaming/core/shared/change.ts";
import { type SharedHistory, sharedState } from "@wargaming/core/shared/shared-history.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { nanoid } from "nanoid";
import {
  type ChangedEntities,
  changedEntities,
  isNothingChanged,
} from "#/logic/changed-entities.ts";
import { CANNOT_CHANGE_MESSAGE } from "#/logic/connection-message.ts";
import type { PlayersSave } from "#/logic/players-form.ts";
import { NO_PRESENCE, type Presence, presenceLost } from "#/logic/players-list.ts";
import {
  type Connection,
  changesToSend,
  connectionBack,
  connectionLost,
  loadWholeGame,
  makeChange,
  openSharedGame,
  playersChange,
  receiveAnswer,
  receiveStep,
  redoChange,
  type SharedGame,
  type SharedUpdate,
  savedPlayers,
  shownHistory,
  undoChange,
  type WholeGame,
} from "#/logic/shared-game.ts";
import {
  answerOf,
  retryDelay,
  type SendAnswer,
  type TableConnection,
  type TableEvent,
} from "#/logic/table-connection.ts";
import type { CommandListener } from "#/renderer/applied-store.ts";
import type { AppStore } from "./app-store.ts";

/** Runs `run` after `ms` milliseconds; returns the cancel function. Tests pass a fake clock. */
export type Timers = { after: (ms: number, run: () => void) => () => void };

export const BROWSER_TIMERS: Timers = {
  after(ms, run) {
    const handle = setTimeout(run, ms);
    return () => clearTimeout(handle);
  },
};

export { CANNOT_CHANGE_MESSAGE };

/** The game store of a shared table: the app's store, plus what the page shows about the table. */
export type SharedStore = AppStore & {
  getConnection(): Connection;
  /** The game's players, as the server last sent them. */
  getPresence(): Presence;
  /** Calls `listener` with each message to show. */
  onMessage(listener: (message: string) => void): () => void;
  /** Calls `listener` with what each of another player's steps changed, when it changed something. */
  onOthersChanged(listener: (changed: ChangedEntities) => void): () => void;
  /** Ends the connection and the timers. */
  dispose(): void;
};

export type SharedStoreOptions = {
  connection: TableConnection;
  timers?: Timers;
  newId?: () => EntityId;
  /** Gives up opening, ending the connection, when it aborts before the table arrives. */
  signal?: AbortSignal;
};

type Listeners<T> = Set<{ call: T }>;

/** A shared table while it follows the server; `game` is undefined until the whole game arrives. */
type Table = {
  connection: TableConnection;
  timers: Timers;
  newId: () => EntityId;
  game: SharedGame | undefined;
  shown: { game: SharedGame; history: SharedHistory; appHistory: History } | undefined;
  presence: Presence;
  saved: number | null;
  sending: boolean;
  failedFollows: number;
  failedSends: number;
  stopFollow: (() => void) | undefined;
  cancelTimer: (() => void) | undefined;
  disposed: boolean;
  opened: (game: SharedGame) => void;
  changed: Listeners<GameStoreListener>;
  applied: Listeners<CommandListener>;
  messages: Listeners<(message: string) => void>;
  othersChanged: Listeners<(changed: ChangedEntities) => void>;
};

function listen<T>(listeners: Listeners<T>, call: T): () => void {
  const entry = { call };
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
  };
}

function tell<A extends unknown[]>(listeners: Listeners<(...args: A) => void>, ...args: A): void {
  for (const { call } of [...listeners]) {
    call(...args);
  }
}

function gameOf(table: Table): SharedGame {
  if (table.game === undefined) {
    throw new Error("The table hasn't arrived");
  }
  return table.game;
}

function setGame(table: Table, game: SharedGame, messages: readonly string[] = []): void {
  table.game = game;
  tell(table.changed);
  for (const message of messages) {
    tell(table.messages, message);
  }
}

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
function ended(table: Table): void {
  table.stopFollow = undefined;
  table.presence = presenceLost(table.presence);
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
  }
}

// req: online.hash
function receivedWholeGame(table: Table, whole: WholeGame): void {
  if (table.game === undefined) {
    const game = openSharedGame(whole);
    table.game = game;
    table.opened(game);
  } else {
    setGame(table, loadWholeGame(table.game, whole));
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
  setGame(table, update.game, update.messages);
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
  if (table.sending || game?.connection !== "connected") {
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

function answered(table: Table, changes: readonly Change[], answers: readonly SendAnswer[]): void {
  table.sending = false;
  table.failedSends = 0;
  if (table.disposed || table.game === undefined) {
    return;
  }
  const update = changes.reduce<SharedUpdate>(
    ({ game, messages }, change, index) => {
      const sent = answers[index];
      if (sent === undefined) {
        return { game, messages };
      }
      const next = receiveAnswer(game, change.id, answerOf(sent));
      return { game: next.game, messages: [...messages, ...next.messages] };
    },
    { game: table.game, messages: [] },
  );
  setGame(table, update.game, update.messages);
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

// req: online.own
// req: online.disconnected
function dispatch(table: Table, command: Command): StoreResult {
  const game = table.game;
  if (game?.connection !== "connected") {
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
function savePlayers(table: Table, save: PlayersSave): void {
  const game = table.game;
  if (game?.connection !== "connected") {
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

// req: online.undo
function moveInHistory(table: Table, changeOf: typeof undoChange): boolean {
  const game = table.game;
  const change = game?.connection === "connected" ? changeOf(game, table.newId()) : undefined;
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
    canChange: () => table.game?.connection === "connected",
    savePlayers: (save) => savePlayers(table, save),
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
    getPresence: () => table.presence,
    onMessage: (listener) => listen(table.messages, listener),
    onOthersChanged: (listener) => listen(table.othersChanged, listener),
    dispose: () => dispose(table),
  };
}

function newTable(options: SharedStoreOptions, opened: Table["opened"]): Table {
  const { connection, timers = BROWSER_TIMERS, newId = nanoid } = options;
  return {
    connection,
    timers,
    newId,
    game: undefined,
    shown: undefined,
    presence: NO_PRESENCE,
    saved: null,
    sending: false,
    failedFollows: 0,
    failedSends: 0,
    stopFollow: undefined,
    cancelTimer: undefined,
    disposed: false,
    opened,
    changed: new Set(),
    applied: new Set(),
    messages: new Set(),
    othersChanged: new Set(),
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
