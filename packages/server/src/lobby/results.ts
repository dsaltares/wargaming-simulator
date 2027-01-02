import type { GameId } from "@wargaming/core/model/game-id.ts";
import {
  choiceOutcome,
  type FinishInput,
  type GameResult,
  type PastCursor,
  type ResultPlayer,
  resultError,
  resultPlayers,
} from "@wargaming/core/model/game-result.ts";
import { gameName } from "@wargaming/core/model/lobby.ts";
import { type ExpressionBuilder, type Kysely, sql, type Transaction } from "kysely";
import type { Database } from "#/db/schema.ts";
import {
  type GameView,
  isFinished,
  isInTooManyGames,
  playerIdsOf,
  playersOfGames,
  showGame,
} from "./lobby.ts";

// The router imports this file, so it must import nothing from Node either (design §3).

export const PAST_GAMES_PAGE = 50;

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

// req: result.live
/** The game's result as browsers are sent it, or null while it is unfinished. A deleted account has no username. */
export async function resultOf(db: Kysely<Database>, gameId: string): Promise<GameResult | null> {
  const row = await db
    .selectFrom("gameResults")
    .leftJoin("users", "users.id", "gameResults.finishedBy")
    .select(["outcome", "finishedAt", "users.username"])
    .where("gameResults.gameId", "=", gameId)
    .executeTakeFirst();
  if (row === undefined) {
    return null;
  }
  const players = await resultPlayersOf(db, [gameId]);
  return {
    outcome: row.outcome,
    players: players.get(gameId) ?? [],
    finishedBy: row.username ?? null,
    finishedAt: row.finishedAt,
  };
}

// req: result.page
// req: result.remove
/**
 * What a finished game's player is sent: its result, with the players it had when it finished, and whether anyone
 * else still has it, for the dialog that removes it. Nothing about seats or its invite.
 */
export type FinishedPlayerView = {
  role: "player";
  id: string;
  game: GameId;
  name: string;
  result: GameResult;
  keptByOthers: boolean;
};

// req: lobby.access
// req: result.page
// req: result.private
/** A game's page as `userId` sees it: a finished one's player is sent its result instead of its summary. */
export async function showGameOrResult(
  db: Kysely<Database>,
  userId: string,
  id: string,
  invite: string | undefined,
): Promise<GameView | FinishedPlayerView | null> {
  const view = await showGame(db, userId, id, invite);
  if (view?.role !== "player") {
    return view;
  }
  const result = await resultOf(db, id);
  if (result === null) {
    return view;
  }
  return {
    role: "player",
    id: view.id,
    game: view.game,
    name: view.name,
    result,
    keptByOthers: view.players.length > 1,
  };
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

const ABANDONED_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

// req: result.abandoned
/**
 * The unfinished games with two or more players whose last step, or creation, last join or reopening if later, is 90
 * days old. Reads one step per game, through the log's primary key, never a whole log.
 */
export function dueToAbandon(db: Kysely<Database>) {
  const cutoff = new Date(Date.now() - ABANDONED_DAYS * DAY_MS).toISOString();
  return db
    .selectFrom("games")
    .select("games.id")
    .where("games.id", "not in", (eb) => eb.selectFrom("gameResults").select("gameResults.gameId"))
    .where((eb) =>
      eb(
        eb
          .selectFrom("gamePlayers")
          .select((inner) => inner.fn.countAll<number>().as("count"))
          .whereRef("gamePlayers.gameId", "=", "games.id"),
        ">=",
        2,
      ),
    )
    .where(lastActive, "<=", cutoff);
}

const lastActive = (eb: ExpressionBuilder<Database, "games">) => {
  const lastJoined = eb
    .selectFrom("gamePlayers")
    .select((inner) => inner.fn.max("gamePlayers.joinedAt").as("joinedAt"))
    .whereRef("gamePlayers.gameId", "=", "games.id");
  const lastStep = eb
    .selectFrom("gameSteps")
    .select("gameSteps.acceptedAt")
    .whereRef("gameSteps.gameId", "=", "games.id")
    .orderBy("gameSteps.seq", "desc")
    .limit(1);
  return sql<string>`max(${eb.ref("games.createdAt")}, coalesce(${eb.ref("games.reopenedAt")}, ''), coalesce((${lastJoined}), ''), coalesce((${lastStep}), ''))`;
};

// req: result.abandoned
/**
 * Finishes the game as "Abandoned" if it is still due, checked again in the same transaction: a step accepted since
 * it was selected keeps it unfinished. Names nobody: no one finished it and no one won.
 */
export function abandonGame(db: Kysely<Database>, id: string): Promise<boolean> {
  return db.transaction().execute(async (trx) => {
    const due = await dueToAbandon(trx).where("games.id", "=", id).executeTakeFirst();
    if (due === undefined) {
      return false;
    }
    const players = await playersOf(trx, id);
    await trx
      .insertInto("gameResults")
      .values({
        gameId: id,
        outcome: "abandoned",
        finishedAt: new Date().toISOString(),
        finishedBy: null,
      })
      .execute();
    const copies = players.map(({ userId }, position) => ({
      gameId: id,
      position,
      userId,
      won: 0,
      conceded: 0,
    }));
    await trx.insertInto("gameResultPlayers").values(copies).execute();
    return true;
  });
}

// req: past.list
export type PastGame = { id: string; game: GameId; name: string; result: GameResult };

// req: past.list
/** `nextCursor` is null on the last page. */
export type PastGames = { games: PastGame[]; nextCursor: PastCursor | null };

type PastRow = {
  id: string;
  game: GameId;
  name: string | null;
  outcome: GameResult["outcome"];
  finishedAt: string;
  finishedBy: string | null;
};

// req: past.list
/**
 * The finished games the player is in, the one finished last first, 50 at a time after `cursor`. Ordered by
 * `finishedAt` and then ID, so games finished in the same millisecond, or in between two pages, are each listed once.
 */
export async function listPastGames(
  db: Kysely<Database>,
  userId: string,
  cursor: PastCursor | null,
): Promise<PastGames> {
  const rows = await pastRows(db, userId, cursor);
  const page = rows.slice(0, PAST_GAMES_PAGE);
  const ids = page.map(({ id }) => id);
  const copies = await resultPlayersOf(db, ids);
  const players = await playersOfGames(db, ids);
  const last = page.at(-1);
  return {
    games: page.map((row) => ({
      id: row.id,
      game: row.game,
      name: gameName(row.name, players.get(row.id)?.[0]?.username ?? ""),
      result: {
        outcome: row.outcome,
        players: copies.get(row.id) ?? [],
        finishedBy: row.finishedBy,
        finishedAt: row.finishedAt,
      },
    })),
    nextCursor:
      rows.length > PAST_GAMES_PAGE && last ? { finishedAt: last.finishedAt, id: last.id } : null,
  };
}

/** One row more than a page, to tell whether there is a next one. */
function pastRows(
  db: Kysely<Database>,
  userId: string,
  cursor: PastCursor | null,
): Promise<PastRow[]> {
  let query = db
    .selectFrom("gameResults")
    .innerJoin("games", "games.id", "gameResults.gameId")
    .innerJoin("gamePlayers", "gamePlayers.gameId", "gameResults.gameId")
    .leftJoin("users", "users.id", "gameResults.finishedBy")
    .select([
      "games.id",
      "games.game",
      "games.name",
      "gameResults.outcome",
      "gameResults.finishedAt",
      "users.username as finishedBy",
    ])
    .where("gamePlayers.userId", "=", userId);
  if (cursor !== null) {
    query = query.where((eb) =>
      eb(
        eb.refTuple("gameResults.finishedAt", "gameResults.gameId"),
        "<",
        eb.tuple(cursor.finishedAt, cursor.id),
      ),
    );
  }
  return query
    .orderBy("gameResults.finishedAt", "desc")
    .orderBy("gameResults.gameId", "desc")
    .limit(PAST_GAMES_PAGE + 1)
    .execute();
}

/** The copy of each game's players made when it finished, in one query. */
async function resultPlayersOf(
  db: Kysely<Database>,
  gameIds: string[],
): Promise<Map<string, ResultPlayer[]>> {
  const byGame = new Map<string, ResultPlayer[]>();
  if (gameIds.length === 0) {
    return byGame;
  }
  const rows = await db
    .selectFrom("gameResultPlayers")
    .leftJoin("users", "users.id", "gameResultPlayers.userId")
    .select(["gameResultPlayers.gameId", "users.username", "won", "conceded"])
    .where("gameResultPlayers.gameId", "in", gameIds)
    .orderBy("gameResultPlayers.gameId")
    .orderBy("gameResultPlayers.position")
    .execute();
  for (const { gameId, username, won, conceded } of rows) {
    const players = byGame.get(gameId) ?? [];
    players.push({ username: username ?? null, won: won === 1, conceded: conceded === 1 });
    byGame.set(gameId, players);
  }
  return byGame;
}
