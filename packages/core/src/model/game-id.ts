import type { GameState } from "./game-state.ts";

// req: pack.state
export const GAME_IDS = ["generic", "triumph"] as const;
export type GameId = (typeof GAME_IDS)[number];

// req: pack.state
export function gameOf(state: GameState): GameId {
  return state.game ?? "generic";
}
