import type { SizePresetId } from "#/table-setup.ts";
import type { GameState } from "./game-state.ts";
import type { Seat } from "./seat.ts";

// req: pack.state
export const GAME_IDS = ["generic", "triumph"] as const;
export type GameId = (typeof GAME_IDS)[number];

export type PlayerLimits = { min: Seat; max: Seat };
// req: pack.new-game
export type NewGame = { type: "sandbox" } | { type: "empty"; size: SizePresetId; map: string };
export type CatalogueEntry = { name: string; players: PlayerLimits; newGame: NewGame };

// req: pack.data
// req: player.limits
// req: lobby.create-players
/** Each game's name, player limits and new game, written once for the packs in `app` and for the server. */
export const GAME_CATALOGUE: Readonly<Record<GameId, CatalogueEntry>> = {
  generic: { name: "Generic", players: { min: 1, max: 8 }, newGame: { type: "sandbox" } },
  triumph: {
    name: "Triumph!",
    players: { min: 2, max: 2 },
    newGame: { type: "empty", size: "triumph", map: "triumph-zones" },
  },
};

// req: pack.state
export function gameOf(state: GameState): GameId {
  return state.game ?? "generic";
}
