import { initTRPC, TRPCError, tracked } from "@trpc/server";
import {
  FinishInputSchema,
  type GameResult,
  PastInputSchema,
  ReopenInputSchema,
} from "@wargaming/core/model/game-result.ts";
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
import { type ChangeRequest, ChangeRequestSchema } from "@wargaming/core/shared/change-request.ts";
import { type Preview, PreviewSchema } from "@wargaming/core/shared/preview.ts";
import { type SharedHistory, sharedState } from "@wargaming/core/shared/shared-history.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { type Kysely, sql } from "kysely";
import { nanoid } from "nanoid";
import { z } from "zod";
import { disconnectGoogle, signInMethodsOf } from "#/account/sign-in-methods.ts";
import type { Database } from "#/db/schema.ts";
import { type PasswordGuesses, refusalOf, type VerifyPassword } from "#/lobby/admission.ts";
import { createGame, joinGame, leaveAllGamesIn, leaveGame, listGames } from "#/lobby/lobby.ts";
import { finishGame, listPastGames, reopenGame, showGameOrResult } from "#/lobby/results.ts";
import { createFeed, type Feed } from "#/table/feed.ts";
import type { CloseReason, Follower, LiveGames, SendAnswer } from "#/table/live-games.ts";
import type { PlayerPresence } from "#/table/presence.ts";

// The app imports this file's types, so it must import nothing from Node, directly or not (design §3).

/** A slow, salted hash of a game's password. */
export type HashPassword = (password: string) => Promise<string>;

/** On a WebSocket: who is signed in now, read again for each call, and whether the socket can't keep up. */
export type LiveTables = {
  currentUserId: () => Promise<string | null>;
  isBehind: () => boolean;
};

/** The ways to sign in this server offers besides a password. */
export type SignInOptions = { google: boolean };

/**
 * What each request knows: the database, who is signed in, the ways to sign in, how to sign this
 * browser out, games' passwords, the live games, and on a WebSocket only, who is signed in now.
 */
export type TrpcContext = {
  db: Kysely<Database>;
  userId: string | null;
  signInOptions: SignInOptions;
  endSession: () => Promise<void>;
  hashPassword: HashPassword;
  verifyPassword: VerifyPassword;
  passwordGuesses: PasswordGuesses;
  liveGames: LiveGames;
  live: LiveTables | null;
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

// req: server.google
const signInOptions = t.procedure.query(({ ctx }): SignInOptions => ctx.signInOptions);

const DeleteAccountInputSchema = z.strictObject({ username: z.string() });

// req: account.delete
// req: account.delete-all
// req: lobby.delete-account
// req: online.log
/**
 * Deletes the account in one transaction: it leaves its games first, since the cascade alone would leave empty
 * games behind; sessions and accounts go by cascade, unused links by their value, and its steps keep no player.
 * Returns the games it left, or null if the username is wrong.
 */
function deleteAccount(
  db: Kysely<Database>,
  userId: string,
  username: string,
): Promise<string[] | null> {
  return db.transaction().execute(async (trx) => {
    const user = await trx
      .selectFrom("users")
      .select("username")
      .where("id", "=", userId)
      .executeTakeFirst();
    // The column is COLLATE NOCASE, so the comparison happens here, case included.
    if (user === undefined || user.username !== username) {
      return null;
    }
    const left = await leaveAllGamesIn(trx, userId);
    await trx
      .deleteFrom("verifications")
      .where(sql<number>`instr(${sql.ref("value")}, ${userId})`, ">", 0)
      .execute();
    await trx.deleteFrom("users").where("id", "=", userId).execute();
    return left;
  });
}

// req: account.delete
// req: online.access
const deleteProcedure = signedInProcedure
  .input(DeleteAccountInputSchema)
  .mutation(async ({ ctx, input }) => {
    const left = await deleteAccount(ctx.db, ctx.userId, input.username);
    if (left === null) {
      throw new TRPCError({ code: "BAD_REQUEST", message: WRONG_USERNAME_MESSAGE });
    }
    await Promise.all(left.map((gameId) => ctx.liveGames.playersChanged(gameId)));
    await ctx.endSession();
    return { deleted: true };
  });

// req: account.google-disconnect
const signInMethods = signedInProcedure.query(({ ctx }) => signInMethodsOf(ctx.db, ctx.userId));

// req: account.google-disconnect
const disconnectGoogleProcedure = signedInProcedure.mutation(async ({ ctx }) => {
  if (!(await disconnectGoogle(ctx.db, ctx.userId))) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Set a password first" });
  }
  return { disconnected: true };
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
// req: online.presence
/** Answers with what happened, not an error: the page shows a message for each (design §2). */
const join = playerProcedure.input(JoinInputSchema).mutation(async ({ ctx, input }) => {
  const checks = { verifyPassword: ctx.verifyPassword, guesses: ctx.passwordGuesses };
  const result =
    (await refusalOf(ctx.db, ctx.userId, input, checks)) ??
    (await joinGame(ctx.db, ctx.userId, input.id));
  if (result === "joined") {
    await ctx.liveGames.playersChanged(input.id);
  }
  return { result };
});

// req: lobby.leave
// req: online.access
// req: online.presence
const leave = playerProcedure.input(LeaveInputSchema).mutation(async ({ ctx, input }) => {
  await leaveGame(ctx.db, ctx.userId, input.id);
  await ctx.liveGames.playersChanged(input.id);
  return { left: true };
});

// req: result.server
/** In the game's queue, so that no step is stored after the result; answers with what happened (design §4). */
const finish = playerProcedure.input(FinishInputSchema).mutation(async ({ ctx, input }) => {
  const result = await ctx.liveGames.changeResult(
    input.id,
    () => finishGame(ctx.db, ctx.userId, input),
    ctx.userId,
  );
  return { result };
});

// req: result.server
// req: result.reopen
const reopen = playerProcedure.input(ReopenInputSchema).mutation(async ({ ctx, input }) => {
  const result = await ctx.liveGames.changeResult(
    input.id,
    () => reopenGame(ctx.db, ctx.userId, input.id),
    ctx.userId,
  );
  return { result };
});

// req: lobby.open-games
// req: lobby.my-games
const list = playerProcedure.query(({ ctx }) => listGames(ctx.db, ctx.userId));

// req: past.list
/** 50 rows and the next cursor; an altered cursor that isn't one is refused by its schema (design §4). */
const past = playerProcedure
  .input(PastInputSchema)
  .query(({ ctx, input }) => listPastGames(ctx.db, ctx.userId, input.cursor ?? null));

// req: lobby.access
// req: result.page
const game = playerProcedure
  .input(GameInputSchema)
  .query(({ ctx, input }) => showGameOrResult(ctx.db, ctx.userId, input.id, input.invite));

// req: online.access
/** On a WebSocket only; the HTTP adapter refuses it. */
const liveProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.live === null) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return next({ ctx: { ...ctx, live: ctx.live } });
});

// req: online.access
/** On a WebSocket only, with a session that still holds. */
const tableProcedure = liveProcedure.use(async ({ ctx, next }) => {
  const userId = await ctx.live.currentUserId();
  if (userId === null) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, userId } });
});

const FollowInputSchema = z.strictObject({
  gameId: z.string(),
  lastEventId: z.string().nullish(),
});

/** The whole game: what a table starts from, or goes on from when it can't from its last step. */
function wholeGame(history: SharedHistory) {
  const { base, entries, step, seq } = history;
  return { type: "game" as const, base, entries, step, seq, hash: hashState(sharedState(history)) };
}

export type WholeGame = ReturnType<typeof wholeGame>;
/** `missed`: a step from before the follow started, which the table catches up on. */
export type StepEvent = { type: "step"; step: Step; missed: boolean };
/** The players, in the order they joined, at the start and after each change. */
export type PlayersEvent = { type: "players"; players: PlayerPresence[] };
/** The game's result, at the start and after each change; `by` is who finished or reopened it, or null. */
export type ResultEvent = { type: "result"; result: GameResult | null; by: string | null };
/** Another follower's drag as it is drawn, or null once it ends; `from` tells followers apart, `by` is its username. */
export type PreviewEvent = { type: "preview"; from: string; by: string; preview: Preview | null };
export type TableEvent = WholeGame | StepEvent | PlayersEvent | ResultEvent | PreviewEvent;

type FeedItem =
  | { type: "step"; step: Step }
  | PlayersEvent
  | ResultEvent
  | PreviewEvent
  | { type: "closed"; reason: CloseReason };

// req: online.access
/** Where the table goes: the game's page after leaving it, `/sign-in` without a session or an account. */
const CLOSED_CODES = { left: "FORBIDDEN", "signed-out": "UNAUTHORIZED" } as const;

/** An event, tracked with the `seq` of the last step the table has once it has the event. */
function trackedEvent(seq: number, event: TableEvent) {
  return tracked(String(seq), event);
}

// req: online.access
// req: online.presence
/** What the follower is told after it starts, from the step `seq` on, until it is closed. */
async function* fed(feed: Feed<FeedItem>, seq: number, signal: AbortSignal) {
  let last = seq;
  for await (const item of feed.items(signal)) {
    if (item.type === "closed") {
      throw new TRPCError({ code: CLOSED_CODES[item.reason] });
    }
    if (item.type === "step") {
      last = item.step.seq;
      yield trackedEvent(last, { ...item, missed: false });
    } else {
      yield trackedEvent(last, item);
    }
  }
}

/** A follower that puts what it is told in `feed`. */
function feedFollower(feed: Feed<FeedItem>, userId: string, live: LiveTables): Follower {
  return {
    userId,
    connection: live,
    id: nanoid(),
    isSignedIn: async () => (await live.currentUserId()) === userId,
    onStep: (step) => feed.push({ type: "step", step }),
    onPlayers: (players) => feed.push({ type: "players", players }),
    onResult: (result, by) => feed.push({ type: "result", result, by }),
    onPreview: (from, by, preview) => feed.push({ type: "preview", from, by, preview }),
    onClose: (reason) => feed.push({ type: "closed", reason }),
  };
}

/** The last step a table has, if `lastEventId` names one. */
function lastSeqOf(lastEventId: string | null | undefined): number | undefined {
  return /^\d{1,15}$/.test(lastEventId ?? "") ? Number(lastEventId) : undefined;
}

// req: online.access
// req: online.share
// req: online.reconnect
// req: online.presence
// req: result.live
/**
 * Starts listening before it reads the game, so that no step falls between the two: the whole game, or the steps
 * after `lastEventId`, then each step as it is accepted and the players and the result whenever they change, until
 * the player may no longer see the table. Each event is tracked with the `seq` of the last step sent.
 */
const follow = tableProcedure.input(FollowInputSchema).subscription(async function* ({
  ctx,
  input,
  signal,
}) {
  // req: live.rate
  const feed = createFeed<FeedItem>({
    isBehind: ctx.live.isBehind,
    latestOf: (item) => (item.type === "preview" ? item.from : undefined),
  });
  const follower = feedFollower(feed, ctx.userId, ctx.live);
  const answer = await ctx.liveGames.follow(input.gameId, follower, lastSeqOf(input.lastEventId));
  if (!answer.ok) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  try {
    if (answer.missed === null) {
      yield trackedEvent(answer.history.seq, wholeGame(answer.history));
    }
    for (const step of answer.missed ?? []) {
      yield trackedEvent(step.seq, { type: "step", step, missed: true });
    }
    yield* fed(feed, answer.history.seq, signal ?? new AbortController().signal);
  } finally {
    answer.stop();
  }
});

const SendInputSchema = z.strictObject({
  gameId: z.string(),
  changes: z.array(z.unknown()),
});

export type TableSendAnswer = SendAnswer | { type: "refused"; refusal: "invalid" };

// req: online.order
// req: online.access
// req: online.draw
/** Answers for each request, in order: one that isn't valid is refused by itself, and the rest go on. */
const send = tableProcedure.input(SendInputSchema).mutation(async ({ ctx, input }) => {
  const answers: TableSendAnswer[] = [];
  for (const sent of input.changes) {
    const request = requestOf(sent);
    answers.push(
      request === null
        ? { type: "refused", refusal: "invalid" }
        : await ctx.liveGames.send(input.gameId, ctx.userId, request),
    );
  }
  return answers;
});

function requestOf(sent: unknown): ChangeRequest | null {
  const request = ChangeRequestSchema.safeParse(sent);
  return request.success ? request.data : null;
}

const PreviewInputSchema = z.strictObject({
  gameId: z.string(),
  preview: z.unknown(),
});

// req: live.access
// req: live.drag
/**
 * Passes a preview on to the game's other followers, reading nothing from the database: the connection's follower
 * was checked (design §3). One that isn't valid is dropped.
 */
const previewProcedure = liveProcedure.input(PreviewInputSchema).mutation(({ ctx, input }) => {
  const sent = PreviewSchema.nullable().safeParse(input.preview);
  if (sent.success) {
    ctx.liveGames.preview(input.gameId, ctx.live, sent.data);
  }
});

export const appRouter = t.router({
  account: t.router({
    setUsername,
    delete: deleteProcedure,
    signInOptions,
    signInMethods,
    disconnectGoogle: disconnectGoogleProcedure,
  }),
  lobby: t.router({ create: createProcedure, list, past, game, join, leave, finish, reopen }),
  table: t.router({ follow, send, preview: previewProcedure }),
});

export type AppRouter = typeof appRouter;
