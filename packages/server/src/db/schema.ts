import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";

// req: server.database
/** Better Auth's four tables under our names, with its own camelCase columns. Dates are ISO strings. */
export type UsersTable = {
  id: string;
  name: string;
  email: string;
  emailVerified: number;
  image: string | null;
  createdAt: string;
  updatedAt: string;
  username: string | null;
};

export type SessionsTable = {
  id: string;
  userId: string;
  token: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AccountsTable = {
  id: string;
  userId: string;
  accountId: string;
  providerId: string;
  accessToken: string | null;
  refreshToken: string | null;
  idToken: string | null;
  accessTokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  scope: string | null;
  password: string | null;
  createdAt: string;
  updatedAt: string;
};

export type VerificationsTable = {
  id: string;
  identifier: string;
  value: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
};

// req: lobby.persist
/** An online game; `name` is null when none was given, `passwordHash` when it is public. */
export type GamesTable = {
  id: string;
  game: GameId;
  name: string | null;
  seats: number;
  passwordHash: string | null;
  inviteToken: string;
  createdAt: string;
  /** When it was left with a single player; null while it has two or more. */
  aloneSince: string | null;
  /** When it was last reopened; null if never. */
  reopenedAt: string | null;
};

export type GamePlayersTable = {
  gameId: string;
  userId: string;
  joinedAt: string;
};

// req: online.persist
/** A game's table: where its undoable history starts, and its current state. States are core's canonical JSON. */
export type GameTablesTable = {
  gameId: string;
  baseState: string;
  baseSeq: number;
  state: string;
  stateHash: string;
  seq: number;
};

// req: online.log
/** A step of a game's log; `userId` is null once its player's account is deleted. */
export type GameStepsTable = {
  gameId: string;
  seq: number;
  changeId: string;
  change: string;
  userId: string | null;
  acceptedAt: string;
  hash: string;
};

// req: result.server
/** A game is finished while it has one; `finishedBy` is null for an abandoned game and once its account is deleted. */
export type GameResultsTable = {
  gameId: string;
  outcome: GameResult["outcome"];
  finishedAt: string;
  finishedBy: string | null;
};

// req: result.server
/** The players a game had when it finished, in the order they joined; `won` and `conceded` are 0 or 1. */
export type GameResultPlayersTable = {
  gameId: string;
  position: number;
  userId: string | null;
  won: number;
  conceded: number;
};

export type Database = {
  users: UsersTable;
  sessions: SessionsTable;
  accounts: AccountsTable;
  verifications: VerificationsTable;
  games: GamesTable;
  gamePlayers: GamePlayersTable;
  gameTables: GameTablesTable;
  gameSteps: GameStepsTable;
  gameResults: GameResultsTable;
  gameResultPlayers: GameResultPlayersTable;
};
