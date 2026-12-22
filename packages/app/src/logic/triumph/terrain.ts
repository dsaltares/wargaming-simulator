import type { GameId } from "@wargaming/core/model/game-id.ts";

// req: pack.crest
export function showsCrestLines(gameId: GameId): boolean {
  return gameId === "triumph";
}
