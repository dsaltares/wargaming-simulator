import { initTRPC, TRPCError } from "@trpc/server";
import { USERNAME_TAKEN_MESSAGE, UsernameSchema } from "@wargaming/core/model/username.ts";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { Database } from "#/db/schema.ts";

// The app imports this file's types, so it must import nothing from Node, directly or not (design §3).

/** What each request knows: the database, and who is signed in. */
export type TrpcContext = { db: Kysely<Database>; userId: string | null };

const t = initTRPC.context<TrpcContext>().create();

const signedInProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.userId === null) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { db: ctx.db, userId: ctx.userId } });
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

export const appRouter = t.router({
  account: t.router({ setUsername }),
});

export type AppRouter = typeof appRouter;
