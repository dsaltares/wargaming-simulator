import {
  choiceOutcome,
  type FinishInput,
  resultError,
  resultPlayers,
} from "@wargaming/core/model/game-result.ts";
import { type Kysely, sql, type Transaction } from "kysely";
import type { Database } from "#/db/schema.ts";
import { isInTooManyGames, playerIdsOf } from "./lobby.ts";

// The router imports this file, so it must import nothing from Node either (design §3).

// req: result.server
export type FinishResult =
  "finished" | "players-changed" | "already-finished" | "invalid" | "not-a-player";

// req: result.reopen
export type ReopenResult = "reopened" | "too-many-games" | "not-finished" | "not-a-player";

type Player = { userId: string; username: string };

// req: result.server
/**
 * Finishes the game in one transaction that checks everything again: the players must still be those the dialog
 * showed, in the same order. Keeps a copy of them, since `gamePlayers` changes when one leaves.
 */
export function finishGame(
  db: Kysely<Database>,
  userId: string,
  input: FinishInput,
): Promise<FinishResult> {
  return db.transaction().execute(async (trx) => {
    const players = await playersOf(trx, input.id);
    const by = players.find((player) => player.userId === userId);
    if (by === undefined) {
      return "not-a-player";
    }
    if (await isFinished(trx, input.id)) {
      return "already-finished";
    }
    const usernames = players.map(({ username }) => username);
    if (!sameUsernames(usernames, input.players)) {
      return "players-changed";
    }
    if (resultError(usernames, input.result) !== null) {
      return "invalid";
    }
    await trx
      .insertInto("gameResults")
      .values({
        gameId: input.id,
        outcome: choiceOutcome(input.result),
        finishedAt: new Date().toISOString(),
        finishedBy: userId,
      })
      .execute();
    const copies = resultPlayers(usernames, input.result, by.username).map((player, position) => ({
      gameId: input.id,
      position,
      userId: players[position]?.userId ?? null,
      won: Number(player.won),
      conceded: Number(player.conceded),
    }));
    await trx.insertInto("gameResultPlayers").values(copies).execute();
    return "finished";
  });
}

// req: result.reopen
/**
 * Clears the result in one transaction, unless a player is in too many unfinished games. A player alone in it
 * starts counting again from now, or the next clean-up could delete it.
 */
export function reopenGame(
  db: Kysely<Database>,
  userId: string,
  id: string,
): Promise<ReopenResult> {
  return db.transaction().execute(async (trx) => {
    const playerIds = await playerIdsOf(trx, id);
    const refusal = await refusalToReopen(trx, userId, id, playerIds);
    if (refusal !== null) {
      return refusal;
    }
    await trx.deleteFrom("gameResultPlayers").where("gameId", "=", id).execute();
    await trx.deleteFrom("gameResults").where("gameId", "=", id).execute();
    const now = new Date().toISOString();
    const aloneSince = playerIds.length === 1 ? { aloneSince: now } : {};
    await trx
      .updateTable("games")
      .set({ reopenedAt: now, ...aloneSince })
      .where("id", "=", id)
      .execute();
    return "reopened";
  });
}

async function refusalToReopen(
  trx: Transaction<Database>,
  userId: string,
  id: string,
  playerIds: readonly string[],
): Promise<Exclude<ReopenResult, "reopened"> | null> {
  if (!playerIds.includes(userId)) {
    return "not-a-player";
  }
  if (!(await isFinished(trx, id))) {
    return "not-finished";
  }
  for (const playerId of playerIds) {
    if (await isInTooManyGames(trx, playerId)) {
      return "too-many-games";
    }
  }
  return null;
}

// req: result.server
export async function isFinished(db: Kysely<Database>, gameId: string): Promise<boolean> {
  const row = await db
    .selectFrom("gameResults")
    .select("gameId")
    .where("gameId", "=", gameId)
    .executeTakeFirst();
  return row !== undefined;
}

/** The players now, in the order they joined, as `lobby.game` shows them. */
async function playersOf(trx: Transaction<Database>, gameId: string): Promise<Player[]> {
  const rows = await trx
    .selectFrom("gamePlayers")
    .innerJoin("users", "users.id", "gamePlayers.userId")
    .select(["gamePlayers.userId", "users.username"])
    .where("gamePlayers.gameId", "=", gameId)
    .orderBy("gamePlayers.joinedAt")
    .orderBy(sql`${sql.ref("gamePlayers")}.rowid`)
    .execute();
  return rows.map(({ userId, username }) => ({ userId, username: username ?? "" }));
}

function sameUsernames(now: readonly string[], shown: readonly string[]): boolean {
  return now.length === shown.length && now.every((username, index) => username === shown[index]);
}
