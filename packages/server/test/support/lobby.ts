import { decodeJson } from "@wargaming/core/codec.ts";
import { GAME_IDS } from "@wargaming/core/model/game-id.ts";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { Database, GamesTable } from "#/db/schema.ts";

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
