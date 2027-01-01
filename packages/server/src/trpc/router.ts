import { initTRPC, TRPCError } from "@trpc/server";
import {
  CreateGameInputSchema,
  GAME_LIMIT_MESSAGE,
  GameInputSchema,
  JoinInputSchema,
  LeaveInputSchema,
} from "@wargaming/core/model/lobby.ts";
import {
  USERNAME_TAKEN_MESSAGE,
  UsernameSchema,
  WRONG_USERNAME_MESSAGE,
} from "@wargaming/core/model/username.ts";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import type { Database } from "#/db/schema.ts";
import { type PasswordGuesses, refusalOf, type VerifyPassword } from "#/lobby/admission.ts";
import {
  createGame,
  joinGame,
  leaveAllGamesIn,
  leaveGame,
  listGames,
  showGame,
} from "#/lobby/lobby.ts";

// The app imports this file's types, so it must import nothing from Node, directly or not (design §3).

/** A slow, salted hash of a game's password. */
export type HashPassword = (password: string) => Promise<string>;

/** What each request knows: the database, who is signed in, how to sign this browser out, and games' passwords. */
export type TrpcContext = {
  db: Kysely<Database>;
  userId: string | null;
  endSession: () => Promise<void>;
  hashPassword: HashPassword;
  verifyPassword: VerifyPassword;
  passwordGuesses: PasswordGuesses;
};

const t = initTRPC.context<TrpcContext>().create();

const signedInProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});

// req: lobby.access
/** Signed in, and with a username. */
const playerProcedure = signedInProcedure.use(async ({ ctx, next }) => {
  const user = await ctx.db
    .selectFrom("users")
    .select("username")
    .where("id", "=", ctx.userId)
    .executeTakeFirst();
  if (!user?.username) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return next();
});

const SetUsernameInputSchema = z.strictObject({ username: UsernameSchema });

// req: account.username-rules
/** SQLite refused a second account with the same username: the unique index decides, not a check before. */
function isUsernameTaken(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "SQLITE_CONSTRAINT_UNIQUE" &&
    error.message.includes("users.username")
  );
}

// req: account.username-rules
// req: account.username-choose
const setUsername = signedInProcedure
  .input(SetUsernameInputSchema)
  .mutation(async ({ ctx, input }) => {
    const saved = await ctx.db
      .updateTable("users")
      .set({ username: input.username, updatedAt: new Date().toISOString() })
      .where("id", "=", ctx.userId)
      .execute()
      .then(
        () => true,
        (error: unknown) => {
          if (isUsernameTaken(error)) {
            return false;
          }
          throw error;
        },
      );
    if (!saved) {
      throw new TRPCError({ code: "CONFLICT", message: USERNAME_TAKEN_MESSAGE });
    }
    return { username: input.username };
  });

const DeleteAccountInputSchema = z.strictObject({ username: z.string() });

// req: account.delete
// req: account.delete-all
// req: lobby.delete-account
/**
 * Deletes the account in one transaction: it leaves its games first, since the cascade alone would leave empty
 * games behind; sessions and accounts go by cascade, unused links by their value.
 */
function deleteAccount(db: Kysely<Database>, userId: string, username: string): Promise<boolean> {
  return db.transaction().execute(async (trx) => {
    const user = await trx
      .selectFrom("users")
      .select("username")
      .where("id", "=", userId)
      .executeTakeFirst();
    // The column is COLLATE NOCASE, so the comparison happens here, case included.
    if (user === undefined || user.username !== username) {
      return false;
    }
    await leaveAllGamesIn(trx, userId);
    await trx
      .deleteFrom("verifications")
      .where(sql<number>`instr(${sql.ref("value")}, ${userId})`, ">", 0)
      .execute();
    await trx.deleteFrom("users").where("id", "=", userId).execute();
    return true;
  });
}

// req: account.delete
const deleteProcedure = signedInProcedure
  .input(DeleteAccountInputSchema)
  .mutation(async ({ ctx, input }) => {
    if (!(await deleteAccount(ctx.db, ctx.userId, input.username))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: WRONG_USERNAME_MESSAGE });
    }
    await ctx.endSession();
    return { deleted: true };
  });

// req: lobby.create
// req: lobby.create-players
// req: lobby.name
// req: lobby.private
// req: lobby.limit
/** The password is hashed before the transaction: scrypt would hold up every other request (design §2). */
const createProcedure = playerProcedure
  .input(CreateGameInputSchema)
  .mutation(async ({ ctx, input }) => {
    const passwordHash =
      input.password === undefined ? null : await ctx.hashPassword(input.password);
    const newGame = {
      game: input.game,
      name: input.name || null,
      seats: input.seats,
      passwordHash,
    };
    const id = await createGame(ctx.db, ctx.userId, newGame);
    if (id === null) {
      throw new TRPCError({ code: "CONFLICT", message: GAME_LIMIT_MESSAGE });
    }
    return { id };
  });

// req: lobby.join
// req: lobby.join-private
// req: lobby.guesses
// req: lobby.invite
// req: lobby.limit
/** Answers with what happened, not an error: the page shows a message for each (design §2). */
const join = playerProcedure.input(JoinInputSchema).mutation(async ({ ctx, input }) => {
  const checks = { verifyPassword: ctx.verifyPassword, guesses: ctx.passwordGuesses };
  const refusal = await refusalOf(ctx.db, ctx.userId, input, checks);
  return { result: refusal ?? (await joinGame(ctx.db, ctx.userId, input.id)) };
});

// req: lobby.leave
const leave = playerProcedure.input(LeaveInputSchema).mutation(async ({ ctx, input }) => {
  await leaveGame(ctx.db, ctx.userId, input.id);
  return { left: true };
});

// req: lobby.open-games
// req: lobby.my-games
const list = playerProcedure.query(({ ctx }) => listGames(ctx.db, ctx.userId));

// req: lobby.access
const game = playerProcedure
  .input(GameInputSchema)
  .query(({ ctx, input }) => showGame(ctx.db, ctx.userId, input.id, input.invite));

export const appRouter = t.router({
  account: t.router({ setUsername, delete: deleteProcedure }),
  lobby: t.router({ create: createProcedure, list, game, join, leave }),
});

export type AppRouter = typeof appRouter;
