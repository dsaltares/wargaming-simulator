import type { GameId } from "@wargaming/core/model/game-id.ts";
import { gameName, MAX_GAMES_PER_PLAYER } from "@wargaming/core/model/lobby.ts";
import { type ExpressionBuilder, type Kysely, sql, type Transaction } from "kysely";
import { nanoid } from "nanoid";
import type { Database } from "#/db/schema.ts";

// The router imports this file, so it must import nothing from Node either (design §3).

export const OPEN_GAMES_LIMIT = 100;

/** What anyone signed in may see of a game: never its password, its invite or an email address. */
export type GameSummary = {
  id: string;
  game: GameId;
  name: string;
  seats: number;
  /** Usernames, in the order they joined. */
  players: string[];
  isPrivate: boolean;
};

// req: lobby.access
export type PlayerView = GameSummary & { role: "player"; inviteToken: string };
export type VisitorView = GameSummary & { role: "visitor"; needsPassword: boolean };
// req: result.private
/** All that someone who isn't in a finished game learns of it. */
export type FinishedVisitorView = { role: "visitor"; finished: true };
export type GameView = PlayerView | VisitorView | FinishedVisitorView;

export type Lobby = { myGames: GameSummary[]; openGames: GameSummary[] };

export type NewGame = {
  game: GameId;
  name: string | null;
  seats: number;
  passwordHash: string | null;
};

type SummaryRow = {
  id: string;
  game: GameId;
  name: string | null;
  seats: number;
  isPrivate: number;
};
type Player = { userId: string; username: string };

const SUMMARY_COLUMNS = ["games.id", "games.game", "games.name", "games.seats"] as const;
const isPrivate = sql<number>`${sql.ref("games.passwordHash")} is not null`.as("isPrivate");
// Players are ordered by when they joined, then by insertion for those who joined in the same millisecond.
const gamePlayersRowid = sql`${sql.ref("gamePlayers")}.rowid`;
const gamesRowid = sql`${sql.ref("games")}.rowid`;

// req: lobby.join
// req: lobby.limit
// req: result.private
export type JoinResult =
  | "joined"
  | "full"
  | "wrong-password"
  | "too-many-games"
  | "too-many-attempts"
  | "not-found"
  | "finished";

// req: lobby.create
// req: lobby.private
// req: lobby.limit
/** Creates a game with its creator as its only player and returns its ID, or null if they are in too many games. */
export function createGame(
  db: Kysely<Database>,
  userId: string,
  newGame: NewGame,
): Promise<string | null> {
  return db.transaction().execute(async (trx) => {
    if (await isInTooManyGames(trx, userId)) {
      return null;
    }
    const id = nanoid();
    const now = new Date().toISOString();
    await trx
      .insertInto("games")
      .values({ id, ...newGame, inviteToken: nanoid(), createdAt: now, aloneSince: now })
      .execute();
    await trx.insertInto("gamePlayers").values({ gameId: id, userId, joinedAt: now }).execute();
    return id;
  });
}

// req: lobby.join
// req: lobby.limit
/**
 * Adds the player as the game's last one, counting and writing in one transaction: SQLite runs them one after
 * another, so two joins can't both take the last seat. Its password or invite was checked before (`refusalOf`).
 */
export function joinGame(db: Kysely<Database>, userId: string, id: string): Promise<JoinResult> {
  return db.transaction().execute(async (trx) => {
    const answer = await answerWithoutJoining(trx, userId, id);
    if (answer !== null) {
      return answer;
    }
    const now = new Date().toISOString();
    await trx.insertInto("gamePlayers").values({ gameId: id, userId, joinedAt: now }).execute();
    await trx.updateTable("games").set({ aloneSince: null }).where("id", "=", id).execute();
    return "joined";
  });
}

/** Why the player isn't to be added: already in the game, or refused. Null when they may join. */
async function answerWithoutJoining(
  trx: Transaction<Database>,
  userId: string,
  id: string,
): Promise<JoinResult | null> {
  const game = await trx
    .selectFrom("games")
    .select("seats")
    .where("id", "=", id)
    .executeTakeFirst();
  if (game === undefined) {
    return "not-found";
  }
  // req: result.private
  if (await isFinished(trx, id)) {
    return "finished";
  }
  const players = await playerIdsOf(trx, id);
  if (players.includes(userId)) {
    return "joined";
  }
  if (await isInTooManyGames(trx, userId)) {
    return "too-many-games";
  }
  return players.length >= game.seats ? "full" : null;
}

// req: lobby.leave
/** Leaves the game in one transaction. */
export function leaveGame(db: Kysely<Database>, userId: string, id: string): Promise<void> {
  return db.transaction().execute((trx) => leaveGameIn(trx, userId, id));
}

// req: lobby.leave
/**
 * Frees the player's seat inside `trx`, then deletes the game if nobody is left, or starts counting how long
 * its one player has been alone. Leaving a game one isn't in changes nothing.
 */
export async function leaveGameIn(
  trx: Transaction<Database>,
  userId: string,
  id: string,
): Promise<void> {
  const { numDeletedRows } = await trx
    .deleteFrom("gamePlayers")
    .where("gameId", "=", id)
    .where("userId", "=", userId)
    .executeTakeFirst();
  if (numDeletedRows === 0n) {
    return;
  }
  const left = (await playerIdsOf(trx, id)).length;
  if (left === 0) {
    await trx.deleteFrom("games").where("id", "=", id).execute();
  } else if (left === 1) {
    const now = new Date().toISOString();
    await trx.updateTable("games").set({ aloneSince: now }).where("id", "=", id).execute();
  }
}

// req: lobby.delete-account
/** Leaves every game the player is in, inside `trx`, exactly as leaving each one does, and returns them. */
export async function leaveAllGamesIn(
  trx: Transaction<Database>,
  userId: string,
): Promise<string[]> {
  const rows = await trx
    .selectFrom("gamePlayers")
    .select("gameId")
    .where("userId", "=", userId)
    .execute();
  for (const { gameId } of rows) {
    await leaveGameIn(trx, userId, gameId);
  }
  return rows.map(({ gameId }) => gameId);
}

export async function playerIdsOf(trx: Transaction<Database>, gameId: string): Promise<string[]> {
  const rows = await trx
    .selectFrom("gamePlayers")
    .select("userId")
    .where("gameId", "=", gameId)
    .execute();
  return rows.map(({ userId }) => userId);
}

// req: lobby.limit
// req: result.reopen
/** Only unfinished games count. */
export async function isInTooManyGames(
  trx: Transaction<Database>,
  userId: string,
): Promise<boolean> {
  const { count } = await trx
    .selectFrom("gamePlayers")
    .select((eb) => eb.fn.countAll<number>().as("count"))
    .where("userId", "=", userId)
    .where("gameId", "not in", (eb) => eb.selectFrom("gameResults").select("gameResults.gameId"))
    .executeTakeFirstOrThrow();
  return count >= MAX_GAMES_PER_PLAYER;
}

// req: lobby.my-games
// req: lobby.open-games
/** "My games", the one joined last first, and "Open games", newest first and at most 100. */
export async function listGames(db: Kysely<Database>, userId: string): Promise<Lobby> {
  const mine = await myGameRows(db, userId);
  const open = await openGameRows(db, userId);
  const players = await playersOfGames(
    db,
    [...mine, ...open].map(({ id }) => id),
  );
  const summarise = (row: SummaryRow) => summaryOf(row, players.get(row.id) ?? []);
  return { myGames: mine.map(summarise), openGames: open.map(summarise) };
}

// req: lobby.access
// req: result.private
/** A game as its player or as a visitor sees it; null if there is no such game. */
export async function showGame(
  db: Kysely<Database>,
  userId: string,
  id: string,
  invite: string | undefined,
): Promise<GameView | null> {
  const row = await db
    .selectFrom("games")
    .select([...SUMMARY_COLUMNS, isPrivate, "games.inviteToken"])
    .where("games.id", "=", id)
    .executeTakeFirst();
  if (row === undefined) {
    return null;
  }
  const players = (await playersOfGames(db, [id])).get(id) ?? [];
  const summary = summaryOf(row, players);
  if (players.some((player) => player.userId === userId)) {
    return { role: "player", ...summary, inviteToken: row.inviteToken };
  }
  if (await isFinished(db, id)) {
    return { role: "visitor", finished: true };
  }
  return {
    role: "visitor",
    ...summary,
    needsPassword: summary.isPrivate && invite !== row.inviteToken,
  };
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

// req: lobby.my-games
// req: lobby.open-games
const finishedGameIds = (eb: ExpressionBuilder<Database, "games">) =>
  eb.selectFrom("gameResults").select("gameResults.gameId");

function myGameRows(db: Kysely<Database>, userId: string): Promise<SummaryRow[]> {
  return db
    .selectFrom("games")
    .innerJoin("gamePlayers", "gamePlayers.gameId", "games.id")
    .select([...SUMMARY_COLUMNS, isPrivate])
    .where("gamePlayers.userId", "=", userId)
    .where("games.id", "not in", finishedGameIds)
    .orderBy("gamePlayers.joinedAt", "desc")
    .orderBy(gamePlayersRowid, "desc")
    .execute();
}

function openGameRows(db: Kysely<Database>, userId: string): Promise<SummaryRow[]> {
  return db
    .selectFrom("games")
    .select([...SUMMARY_COLUMNS, isPrivate])
    .where("games.id", "not in", (eb) =>
      eb
        .selectFrom("gamePlayers")
        .select("gamePlayers.gameId")
        .where("gamePlayers.userId", "=", userId),
    )
    .where(
      (eb) =>
        eb
          .selectFrom("gamePlayers")
          .select((count) => count.fn.countAll<number>().as("taken"))
          .whereRef("gamePlayers.gameId", "=", "games.id"),
      "<",
      (eb) => eb.ref("games.seats"),
    )
    .where("games.id", "not in", finishedGameIds)
    .orderBy("games.createdAt", "desc")
    .orderBy(gamesRowid, "desc")
    .limit(OPEN_GAMES_LIMIT)
    .execute();
}

/** The players of each game now, in the order they joined, in one query. */
export async function playersOfGames(
  db: Kysely<Database>,
  gameIds: string[],
): Promise<Map<string, Player[]>> {
  const byGame = new Map<string, Player[]>();
  if (gameIds.length === 0) {
    return byGame;
  }
  const rows = await db
    .selectFrom("gamePlayers")
    .innerJoin("users", "users.id", "gamePlayers.userId")
    .select(["gamePlayers.gameId", "gamePlayers.userId", "users.username"])
    .where("gamePlayers.gameId", "in", gameIds)
    .orderBy("gamePlayers.joinedAt")
    .orderBy(gamePlayersRowid)
    .execute();
  for (const { gameId, userId, username } of rows) {
    const players = byGame.get(gameId) ?? [];
    players.push({ userId, username: username ?? "" });
    byGame.set(gameId, players);
  }
  return byGame;
}

// req: lobby.name
function summaryOf(row: SummaryRow, players: Player[]): GameSummary {
  const usernames = players.map(({ username }) => username);
  return {
    id: row.id,
    game: row.game,
    name: gameName(row.name, usernames[0] ?? ""),
    seats: row.seats,
    players: usernames,
    isPrivate: row.isPrivate === 1,
  };
}
