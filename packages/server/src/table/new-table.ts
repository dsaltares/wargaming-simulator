import { encodeJson } from "@wargaming/core/codec.ts";
import type { GameId } from "@wargaming/core/model/game-id.ts";
import { type GameState, GameStateSchema } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { newGameFor } from "@wargaming/core/new-game.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import type { Kysely } from "kysely";
import { nanoid } from "nanoid";
import type { Database } from "#/db/schema.ts";

// req: online.start
/**
 * Makes and stores the first state of a game's table: its pack's new game, with the default players. Its queue
 * calls it once, when the table is first opened, so everyone gets the same IDs.
 */
export async function insertNewTable(
  db: Kysely<Database>,
  gameId: string,
  game: GameId,
  newId: () => EntityId = () => nanoid(),
): Promise<GameState> {
  const state = newGameFor(game, newId);
  const text = encodeJson(GameStateSchema, state);
  await db
    .insertInto("gameTables")
    .values({
      gameId,
      baseState: text,
      baseSeq: 0,
      state: text,
      stateHash: hashState(state),
      seq: 0,
    })
    .execute();
  return state;
}
