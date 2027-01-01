import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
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
import type { Kysely } from "kysely";
import type { Database, GameTablesTable } from "#/db/schema.ts";
import { insertNewTable } from "./new-table.ts";

/** The database as the live games use it; `createLiveGames` takes it so that tests can slow or fail one part. */
export type TableStore = {
  /** The game's history, made on first opening; null if there is no such game. */
  openTable: (gameId: string) => Promise<SharedHistory | null>;
  /** The player's username, or null if they aren't in the game or have no username. */
  usernameOf: (gameId: string, userId: string) => Promise<string | null>;
  /** The number of the game's step with this change, or null if it has none. */
  acceptedSeq: (gameId: string, changeId: ChangeId) => Promise<number | null>;
  /** Stores the step and the state it led to, all or nothing. */
  storeStep: (gameId: string, accepted: AcceptedStep) => Promise<void>;
};

export type AcceptedStep = { step: Step; userId: string; state: GameState };

/** The table of a game couldn't be opened: its log doesn't lead to its state, or can't be read. */
export class TableOpenError extends Error {}

export function createTableStore(db: Kysely<Database>): TableStore {
  return {
    openTable: (gameId) => openTable(db, gameId),
    usernameOf: (gameId, userId) => usernameOf(db, gameId, userId),
    acceptedSeq: (gameId, changeId) => acceptedSeq(db, gameId, changeId),
    storeStep: (gameId, accepted) => storeStep(db, gameId, accepted),
  };
}

// req: online.start
// req: online.persist
async function openTable(db: Kysely<Database>, gameId: string): Promise<SharedHistory | null> {
  const row = await db
    .selectFrom("games")
    .leftJoin("gameTables", "gameTables.gameId", "games.id")
    .select(["games.game", "baseState", "baseSeq", "stateHash", "seq"])
    .where("games.id", "=", gameId)
    .executeTakeFirst();
  if (row === undefined) {
    return null;
  }
  const { baseState, baseSeq, stateHash, seq } = row;
  if (baseState === null || baseSeq === null || stateHash === null || seq === null) {
    return startSharedHistory(await insertNewTable(db, gameId, row.game));
  }
  return replayed(db, gameId, { baseState, baseSeq, stateHash, seq });
}

type Kept = Pick<GameTablesTable, "baseState" | "baseSeq" | "stateHash" | "seq">;

// req: online.persist
/** Replays the log from `baseState`: the commands that count, at the step the undos and redos left. */
async function replayed(db: Kysely<Database>, gameId: string, kept: Kept): Promise<SharedHistory> {
  const base = decodeJson(GameStateSchema, kept.baseState);
  if (!base.ok) {
    throw new TableOpenError(`The table of game ${gameId} has an unreadable base state`);
  }
  const rows = await db
    .selectFrom("gameSteps")
    .select(["seq", "change"])
    .where("gameId", "=", gameId)
    .where("seq", ">", kept.baseSeq)
    .orderBy("seq")
    .execute();
  const history = historyFrom({
    base: base.value,
    ...countingEntries(rows.map(({ seq, change }) => decodedChange(gameId, seq, change))),
    seq: kept.seq,
  });
  if (!history.ok || hashState(sharedState(history.history)) !== kept.stateHash) {
    throw new TableOpenError(`The log of game ${gameId} doesn't replay to its state`);
  }
  return history.history;
}

function decodedChange(gameId: string, seq: number, text: string): Change {
  const change = decodeJson(ChangeSchema, text);
  if (!change.ok) {
    throw new TableOpenError(`Step ${seq} of game ${gameId} can't be read`);
  }
  return change.value;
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
async function acceptedSeq(
  db: Kysely<Database>,
  gameId: string,
  changeId: ChangeId,
): Promise<number | null> {
  const row = await db
    .selectFrom("gameSteps")
    .select("seq")
    .where("gameId", "=", gameId)
    .where("changeId", "=", changeId)
    .executeTakeFirst();
  return row?.seq ?? null;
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
