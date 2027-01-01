import type { GameState } from "./game-state.ts";
import type { Seat } from "./seat.ts";

// req: pack.state
export const GAME_IDS = ["generic", "triumph"] as const;
export type GameId = (typeof GAME_IDS)[number];

export type PlayerLimits = { min: Seat; max: Seat };
export type CatalogueEntry = { name: string; players: PlayerLimits };

// req: pack.data
// req: player.limits
// req: lobby.create-players
/** Each game's name and player limits, written once for the packs in `app` and for the server. */
export const GAME_CATALOGUE: Readonly<Record<GameId, CatalogueEntry>> = {
  generic: { name: "Generic", players: { min: 1, max: 8 } },
  triumph: { name: "Triumph!", players: { min: 2, max: 2 } },
};

// req: pack.state
export function gameOf(state: GameState): GameId {
  return state.game ?? "generic";
}
