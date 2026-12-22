import type { GameId } from "@wargaming/core/model/game-id.ts";

// req: pack.crest
/** Whether the game draws its hills' crest lines. */
export function showsCrestLines(gameId: GameId): boolean {
  return gameId === "triumph";
}
