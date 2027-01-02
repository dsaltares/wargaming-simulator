import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import { type GameState, GameStateSchema } from "@wargaming/core/model/game-state.ts";
import { type Change, type ChangeId, ChangeSchema } from "@wargaming/core/shared/change.ts";
import {
  countingEntries,
  historyFrom,
  type SharedHistory,
  sharedState,
  startSharedHistory,
} from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { type Kysely, sql } from "kysely";
import type { Database, GameTablesTable } from "#/db/schema.ts";
import { isFinished } from "#/lobby/lobby.ts";
import { resultOf } from "#/lobby/results.ts";
import { insertNewTable } from "./new-table.ts";

/** The database as the live games use it; `createLiveGames` takes it so that tests can slow or fail one part. */
export type TableStore = {
  /** The game's history, made on first opening; null if there is no such game. */
  openTable: (gameId: string) => Promise<SharedHistory | null>;
  /** The game's players with a username, in the order they joined; none if there is no such game. */
  playersOf: (gameId: string) => Promise<SeatedPlayer[]>;
  /** The player's username, or null if they aren't in the game or have no username. */
  usernameOf: (gameId: string, userId: string) => Promise<string | null>;
  /** The game's step with this change, or null if it has none. */
  acceptedStep: (gameId: string, changeId: ChangeId) => Promise<LoggedStep | null>;
  /** Whether the game has a result, read from the database each time. */
  isFinished: (gameId: string) => Promise<boolean>;
  /** The game's result, or null while it is unfinished. */
  resultOf: (gameId: string) => Promise<GameResult | null>;
  /** Stores the step and the state it led to, all or nothing. */
  storeStep: (gameId: string, accepted: AcceptedStep) => Promise<void>;
  /** The game's steps after `after` up to `upTo`, or null if a table can't go on from `after`. */
  stepsBetween: (gameId: string, after: number, upTo: number) => Promise<Step[] | null>;
};

export type SeatedPlayer = { userId: string; username: string };

/** A step of the log: its number, and its change, or null if the change can no longer be decoded. */
export type LoggedStep = { seq: number; change: Change | null };

export type AcceptedStep = { step: Step; userId: string; state: GameState };

export type TableStoreOptions = {
  /** Prints a line that isn't an error, such as a game going on from its kept state. */
  log: (message: string) => void;
};

/** The table of a game couldn't be opened: not even its kept state can be read. */
export class TableOpenError extends Error {}

export function createTableStore(db: Kysely<Database>, { log }: TableStoreOptions): TableStore {
  return {
    openTable: (gameId) => openTable(db, log, gameId),
    playersOf: (gameId) => playersOf(db, gameId),
    usernameOf: (gameId, userId) => usernameOf(db, gameId, userId),
    acceptedStep: (gameId, changeId) => acceptedStep(db, gameId, changeId),
    isFinished: (gameId) => isFinished(db, gameId),
    resultOf: (gameId) => resultOf(db, gameId),
    storeStep: (gameId, accepted) => storeStep(db, gameId, accepted),
    stepsBetween: (gameId, after, upTo) => stepsBetween(db, gameId, after, upTo),
  };
}

// req: online.start
// req: online.persist
// req: online.rules-change
async function openTable(
  db: Kysely<Database>,
  log: (message: string) => void,
  gameId: string,
): Promise<SharedHistory | null> {
  const row = await db
    .selectFrom("games")
    .leftJoin("gameTables", "gameTables.gameId", "games.id")
    .select(["games.game", "baseState", "baseSeq", "state", "stateHash", "seq"])
    .where("games.id", "=", gameId)
    .executeTakeFirst();
  if (row === undefined) {
    return null;
  }
  const { baseState, baseSeq, state, stateHash, seq } = row;
  if (
    baseState === null ||
    baseSeq === null ||
    state === null ||
    stateHash === null ||
    seq === null
  ) {
    return startSharedHistory(await insertNewTable(db, gameId, row.game));
  }
  const kept = { baseState, baseSeq, state, stateHash, seq };
  return (await replayed(db, gameId, kept)) ?? (await rebased(db, log, gameId, kept));
}

type Kept = Omit<GameTablesTable, "gameId">;

// req: online.persist
/**
 * Replays the log from `baseState`: the commands that count, at the step the undos and redos left. Null if something
 * can't be decoded or applied, or the replay doesn't lead to `stateHash`.
 */
async function replayed(
  db: Kysely<Database>,
  gameId: string,
  kept: Kept,
): Promise<SharedHistory | null> {
  const base = decodeJson(GameStateSchema, kept.baseState);
  if (!base.ok) {
    return null;
  }
  const rows = await db
    .selectFrom("gameSteps")
    .select("change")
    .where("gameId", "=", gameId)
    .where("seq", ">", kept.baseSeq)
    .orderBy("seq")
    .execute();
  const changes = decodedChanges(rows.map(({ change }) => change));
  if (changes === null) {
    return null;
  }
  const history = historyFrom({ base: base.value, ...countingEntries(changes), seq: kept.seq });
  if (!history.ok || hashState(sharedState(history.history)) !== kept.stateHash) {
    return null;
  }
  return history.history;
}

function decodedChanges(texts: readonly string[]): Change[] | null {
  const changes: Change[] = [];
  for (const text of texts) {
    const change = decodeJson(ChangeSchema, text);
    if (!change.ok) {
      return null;
    }
    changes.push(change.value);
  }
  return changes;
}

// req: online.rules-change
/** Goes on from the kept state, which becomes the new base: the log keeps its steps, with nothing to undo before it. */
async function rebased(
  db: Kysely<Database>,
  log: (message: string) => void,
  gameId: string,
  kept: Kept,
): Promise<SharedHistory> {
  const state = decodeJson(GameStateSchema, kept.state);
  if (!state.ok) {
    throw new TableOpenError(
      `The kept state of game ${gameId} can't be read: ${state.error.message}`,
    );
  }
  await db
    .updateTable("gameTables")
    .set({ baseState: kept.state, baseSeq: kept.seq })
    .where("gameId", "=", gameId)
    .execute();
  log(`The log of game ${gameId} no longer replays to its state; it goes on from that state`);
  return startSharedHistory(state.value, kept.seq);
}

// req: online.presence
// req: online.access
async function playersOf(db: Kysely<Database>, gameId: string): Promise<SeatedPlayer[]> {
  const rows = await db
    .selectFrom("gamePlayers")
    .innerJoin("users", "users.id", "gamePlayers.userId")
    .select(["gamePlayers.userId", "users.username"])
    .where("gamePlayers.gameId", "=", gameId)
    .where("users.username", "is not", null)
    .orderBy("gamePlayers.joinedAt")
    .orderBy(sql`${sql.ref("gamePlayers")}.rowid`)
    .execute();
  return rows.flatMap(({ userId, username }) => (username ? [{ userId, username }] : []));
}

// req: online.access
async function usernameOf(
  db: Kysely<Database>,
  gameId: string,
  userId: string,
): Promise<string | null> {
  const row = await db
    .selectFrom("gamePlayers")
    .innerJoin("users", "users.id", "gamePlayers.userId")
    .select("users.username")
    .where("gamePlayers.gameId", "=", gameId)
    .where("gamePlayers.userId", "=", userId)
    .executeTakeFirst();
  return row?.username ?? null;
}

// req: online.once
async function acceptedStep(
  db: Kysely<Database>,
  gameId: string,
  changeId: ChangeId,
): Promise<LoggedStep | null> {
  const row = await db
    .selectFrom("gameSteps")
    .select(["seq", "change"])
    .where("gameId", "=", gameId)
    .where("changeId", "=", changeId)
    .executeTakeFirst();
  if (row === undefined) {
    return null;
  }
  const change = decodeJson(ChangeSchema, row.change);
  return { seq: row.seq, change: change.ok ? change.value : null };
}

// req: online.persist
// req: online.log
function storeStep(
  db: Kysely<Database>,
  gameId: string,
  { step, userId, state }: AcceptedStep,
): Promise<void> {
  return db.transaction().execute(async (trx) => {
    await trx
      .insertInto("gameSteps")
      .values({
        gameId,
        seq: step.seq,
        changeId: step.change.id,
        change: encodeJson(ChangeSchema, step.change),
        userId,
        acceptedAt: new Date().toISOString(),
        hash: step.hash,
      })
      .execute();
    await trx
      .updateTable("gameTables")
      .set({ state: encodeJson(GameStateSchema, state), stateHash: step.hash, seq: step.seq })
      .where("gameId", "=", gameId)
      .execute();
  });
}

// req: online.reconnect
/** Steps from before the undoable history, of a deleted account, or unreadable, can't be sent again. */
async function stepsBetween(
  db: Kysely<Database>,
  gameId: string,
  after: number,
  upTo: number,
): Promise<Step[] | null> {
  const table = await db
    .selectFrom("gameTables")
    .select("baseSeq")
    .where("gameId", "=", gameId)
    .executeTakeFirst();
  if (table === undefined || after < table.baseSeq || after > upTo) {
    return null;
  }
  const rows = await db
    .selectFrom("gameSteps")
    .leftJoin("users", "users.id", "gameSteps.userId")
    .select(["seq", "change", "hash", "users.username"])
    .where("gameId", "=", gameId)
    .where("seq", ">", after)
    .where("seq", "<=", upTo)
    .orderBy("seq")
    .execute();
  const steps: Step[] = [];
  for (const { seq, change, hash, username } of rows) {
    const decoded = decodeJson(ChangeSchema, change);
    if (!username || !decoded.ok) {
      return null;
    }
    steps.push({ seq, change: decoded.value, by: username, hash });
  }
  return steps;
}
