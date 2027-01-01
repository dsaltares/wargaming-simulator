import { decodeJson } from "@wargaming/core/codec.ts";
import { GAME_IDS } from "@wargaming/core/model/game-id.ts";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { Database, GamesTable } from "#/db/schema.ts";
import type { Browser } from "./browser.ts";

const SummarySchema = z.strictObject({
  id: z.string(),
  game: z.enum(GAME_IDS),
  name: z.string(),
  seats: z.number(),
  players: z.array(z.string()),
  isPrivate: z.boolean(),
});

export const LobbySchema = z.strictObject({
  myGames: z.array(SummarySchema),
  openGames: z.array(SummarySchema),
});

export const GameViewSchema = z
  .discriminatedUnion("role", [
    SummarySchema.extend({ role: z.literal("player"), inviteToken: z.string() }),
    SummarySchema.extend({ role: z.literal("visitor"), needsPassword: z.boolean() }),
  ])
  .nullable();

export const CreatedSchema = z.strictObject({ id: z.string() });

export const JoinedSchema = z.strictObject({
  result: z.enum([
    "joined",
    "full",
    "wrong-password",
    "too-many-games",
    "too-many-attempts",
    "not-found",
  ]),
});

const TrpcAnswerSchema = z.object({ result: z.object({ data: z.unknown() }) });

/** The data of a successful tRPC answer, checked against `schema`. */
export async function dataOf<T extends z.ZodType>(
  response: Response,
  schema: T,
): Promise<z.output<T>> {
  const text = await response.text();
  const answer = decodeJson(TrpcAnswerSchema, text);
  const data = answer.ok ? schema.safeParse(answer.value.result.data) : undefined;
  if (!data?.success) {
    throw new Error(`Unexpected answer ${response.status}: ${text}`);
  }
  return data.data;
}

/** A confirmed account with a username, written straight into the database. */
export async function insertUser(db: Kysely<Database>, username: string): Promise<string> {
  const now = new Date().toISOString();
  const id = `user-${username}`;
  await db
    .insertInto("users")
    .values({
      id,
      name: "",
      email: `${username.toLowerCase()}@example.com`,
      emailVerified: 1,
      username,
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  return id;
}

export type InsertedGame = Partial<GamesTable> & { id: string; createdAt: string };

/** A game and its players, in the order given, written straight into the database. */
export async function insertGame(
  db: Kysely<Database>,
  game: InsertedGame,
  playerIds: string[],
): Promise<void> {
  await db
    .insertInto("games")
    .values({
      game: "generic",
      name: null,
      seats: 2,
      passwordHash: null,
      inviteToken: `invite-${game.id}`,
      aloneSince: null,
      ...game,
    })
    .execute();
  for (const userId of playerIds) {
    await db
      .insertInto("gamePlayers")
      .values({ gameId: game.id, userId, joinedAt: game.createdAt })
      .execute();
  }
}

/** Creates a game through the API and returns its ID, failing the test if it isn't created. */
export async function createdGame(
  browser: Browser,
  input: Record<string, unknown>,
): Promise<string> {
  const response = await browser.createGame(input);
  if (response.status !== 200) {
    throw new Error(`Cannot create the game: ${response.status} ${await response.text()}`);
  }
  return (await dataOf(response, CreatedSchema)).id;
}

/** Joins a game through the API and returns what the server answered. */
export async function joinResult(
  browser: Browser,
  input: Record<string, unknown>,
): Promise<z.output<typeof JoinedSchema>["result"]> {
  return (await dataOf(await browser.joinGame(input), JoinedSchema)).result;
}

/** The invite's secret of a game, as one of its players sees it. */
export async function inviteOf(browser: Browser, id: string): Promise<string> {
  const view = await dataOf(await browser.showGame(id), GameViewSchema);
  if (view?.role !== "player") {
    throw new Error(`Not a player of ${id}`);
  }
  return view.inviteToken;
}

export async function gameCount(db: Kysely<Database>): Promise<number> {
  return (await db.selectFrom("games").select("id").execute()).length;
}
