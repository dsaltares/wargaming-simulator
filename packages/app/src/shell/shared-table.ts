import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameStoreListener } from "@wargaming/core/game-store.ts";
import type { History } from "@wargaming/core/history.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { ChangeId } from "@wargaming/core/shared/change.ts";
import type { SharedHistory } from "@wargaming/core/shared/shared-history.ts";
import { nanoid } from "nanoid";
import type { ChangedEntities } from "#/logic/changed-entities.ts";
import { NO_PRESENCE, type Presence } from "#/logic/players-list.ts";
import type { Rolled, SharedGame, SharedUpdate } from "#/logic/shared-game.ts";
import type { TableConnection } from "#/logic/table-connection.ts";
import type { CommandListener, DiceCommand, RolledListener } from "#/renderer/applied-store.ts";
import { newPreviewsStore, type PreviewsStore } from "./shared-previews.ts";

/** Runs `run` after `ms` milliseconds; returns the cancel function. Tests pass a fake clock. */
export type Timers = { after: (ms: number, run: () => void) => () => void };

export const BROWSER_TIMERS: Timers = {
  after(ms, run) {
    const handle = setTimeout(run, ms);
    return () => clearTimeout(handle);
  },
};

export type SharedStoreOptions = {
  connection: TableConnection;
  timers?: Timers;
  newId?: () => EntityId;
  /** Gives up opening, ending the connection, when it aborts before the table arrives. */
  signal?: AbortSignal;
};

/** A change of the game's result: `by` who made it, or null at the start and for the server's own. */
export type ResultChange = { result: GameResult | null; by: string | null };

export type Listeners<T> = Set<{ call: T }>;

/** A shared table while it follows the server; `game` is undefined until the whole game arrives. */
export type Table = {
  connection: TableConnection;
  timers: Timers;
  newId: () => EntityId;
  game: SharedGame | undefined;
  shown: { game: SharedGame; history: SharedHistory; appHistory: History } | undefined;
  presence: Presence;
  previews: PreviewsStore;
  saved: number | null;
  sending: boolean;
  failedFollows: number;
  failedSends: number;
  stopFollow: (() => void) | undefined;
  cancelTimer: (() => void) | undefined;
  disposed: boolean;
  /** The `onRolled` of each of one's own rolls on its way. */
  rolling: Map<ChangeId, RolledListener>;
  opened: (game: SharedGame) => void;
  changed: Listeners<GameStoreListener>;
  applied: Listeners<CommandListener>;
  messages: Listeners<(message: string) => void>;
  results: Listeners<(change: ResultChange) => void>;
  othersChanged: Listeners<(changed: ChangedEntities) => void>;
};

export function listen<T>(listeners: Listeners<T>, call: T): () => void {
  const entry = { call };
  listeners.add(entry);
  return () => {
    listeners.delete(entry);
  };
}

export function tell<A extends unknown[]>(
  listeners: Listeners<(...args: A) => void>,
  ...args: A
): void {
  for (const { call } of [...listeners]) {
    call(...args);
  }
}

export function gameOf(table: Table): SharedGame {
  if (table.game === undefined) {
    throw new Error("The table hasn't arrived");
  }
  return table.game;
}

export function setGame(table: Table, game: SharedGame, messages: readonly string[] = []): void {
  table.game = game;
  tell(table.changed);
  for (const message of messages) {
    tell(table.messages, message);
  }
}

// req: online.roll-wait
/**
 * Shows an update, and ends one's own roll that it holds: a live one tumbles, and its `onRolled`
 * runs once. A roll that was refused meanwhile forgets its `onRolled`.
 */
export function took(table: Table, update: SharedUpdate, { live }: { live: boolean }): void {
  setGame(table, update.game, update.messages);
  if (update.rolled !== undefined) {
    rolled(table, update.rolled, { live });
  }
  for (const id of table.rolling.keys()) {
    if (!update.game.pending.some(({ change }) => change.id === id)) {
      table.rolling.delete(id);
    }
  }
}

function rolled(table: Table, { id, command }: Rolled, { live }: { live: boolean }): void {
  if (live) {
    tell(table.applied, command);
  }
  const onRolled = table.rolling.get(id);
  table.rolling.delete(id);
  if (onRolled !== undefined && isDiceCommand(command)) {
    onRolled(command);
  }
}

export function isDiceCommand(command: Command): command is DiceCommand {
  return command.type === "dice.roll" || command.type === "dice.reroll";
}

export function newTable(options: SharedStoreOptions, opened: Table["opened"]): Table {
  const { connection, timers = BROWSER_TIMERS, newId = nanoid } = options;
  return {
    connection,
    timers,
    newId,
    game: undefined,
    shown: undefined,
    presence: NO_PRESENCE,
    previews: newPreviewsStore(),
    saved: null,
    sending: false,
    failedFollows: 0,
    failedSends: 0,
    stopFollow: undefined,
    cancelTimer: undefined,
    disposed: false,
    rolling: new Map(),
    opened,
    changed: new Set(),
    applied: new Set(),
    messages: new Set(),
    results: new Set(),
    othersChanged: new Set(),
  };
}
