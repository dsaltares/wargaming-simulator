import type { GameId } from "@wargaming/core/model/game-id.ts";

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
};

export type GamePlayersTable = {
  gameId: string;
  userId: string;
  joinedAt: string;
};

export type Database = {
  users: UsersTable;
  sessions: SessionsTable;
  accounts: AccountsTable;
  verifications: VerificationsTable;
  games: GamesTable;
  gamePlayers: GamePlayersTable;
};
