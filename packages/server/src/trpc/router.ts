import { initTRPC, TRPCError } from "@trpc/server";
import { USERNAME_TAKEN_MESSAGE, UsernameSchema } from "@wargaming/core/model/username.ts";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import type { Database } from "#/db/schema.ts";

// The app imports this file's types, so it must import nothing from Node, directly or not (design §3).

/** What each request knows: the database, who is signed in, and how to sign this browser out. */
export type TrpcContext = {
  db: Kysely<Database>;
  userId: string | null;
  endSession: () => Promise<void>;
};

const t = initTRPC.context<TrpcContext>().create();

const signedInProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } });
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

export const WRONG_USERNAME_MESSAGE = "That isn't your username";

// req: account.delete
// req: account.delete-all
/** Deletes the account in one transaction; sessions and accounts go by cascade, unused links by their value. */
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

export const appRouter = t.router({
  account: t.router({ setUsername, delete: deleteProcedure }),
});

export type AppRouter = typeof appRouter;
