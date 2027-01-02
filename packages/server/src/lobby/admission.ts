import type { Kysely } from "kysely";
import type { Database } from "#/db/schema.ts";
import { isFinished, type JoinResult } from "./lobby.ts";

// The router imports this file, so it must import nothing from Node either (design §3).

/** Whether `password` is the one `hash` was made from, exactly as typed. */
export type VerifyPassword = (hash: string, password: string) => Promise<boolean>;

// req: lobby.guesses
/** The guesses each player has left at each game's password. */
export type PasswordGuesses = {
  /** Counts one guess; false when the player has none left. */
  take: (userId: string, gameId: string) => Promise<boolean>;
  /** Gives back the guess of a right password. */
  giveBack: (userId: string, gameId: string) => Promise<void>;
};

export type JoinAttempt = {
  id: string;
  password?: string | undefined;
  invite?: string | undefined;
};

export type AdmissionChecks = { verifyPassword: VerifyPassword; guesses: PasswordGuesses };

// req: lobby.join-private
// req: lobby.guesses
// req: lobby.invite
// req: result.private
/**
 * Why the player may not take a seat, or null when they may: checked outside the transaction, since scrypt would
 * hold up every other request (design §2). A guess is taken before comparing, so guesses sent at once can't get past.
 * A finished game is refused before its password is looked at, so no guess is taken.
 */
export async function refusalOf(
  db: Kysely<Database>,
  userId: string,
  { id, password, invite }: JoinAttempt,
  { verifyPassword, guesses }: AdmissionChecks,
): Promise<JoinResult | null> {
  const game = await db
    .selectFrom("games")
    .select(["passwordHash", "inviteToken"])
    .where("id", "=", id)
    .executeTakeFirst();
  if (game === undefined) {
    return "not-found";
  }
  if (await isFinished(db, id)) {
    return "finished";
  }
  if (game.passwordHash === null || invite === game.inviteToken || (await isIn(db, userId, id))) {
    return null;
  }
  if (password === undefined) {
    return "wrong-password";
  }
  if (!(await guesses.take(userId, id))) {
    return "too-many-attempts";
  }
  if (!(await verifyPassword(game.passwordHash, password))) {
    return "wrong-password";
  }
  await guesses.giveBack(userId, id);
  return null;
}

async function isIn(db: Kysely<Database>, userId: string, gameId: string): Promise<boolean> {
  const row = await db
    .selectFrom("gamePlayers")
    .select("userId")
    .where("gameId", "=", gameId)
    .where("userId", "=", userId)
    .executeTakeFirst();
  return row !== undefined;
}
