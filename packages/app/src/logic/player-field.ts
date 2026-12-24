import type { GameState } from "@wargaming/core/model/game-state.ts";
import { type Player, playersOf } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { PLAYER_COLOUR_CATALOG } from "./player-colours.ts";
import { deploymentSeat } from "./triumph/deployment-text.ts";

/** What the Player field of "Add unit" offers, and the seat it starts at. */
export type PlayerChoice = { players: readonly Player[]; seat: Seat };

// req: player.add-field
/**
 * The game's players, starting at the player whose deployment step it is, else at `last` while the
 * game has that seat, else at its first player.
 */
export function playerChoice(state: GameState, last: Seat | null): PlayerChoice {
  const players = playersOf(state);
  const first = deploymentSeat(state) ?? last;
  const kept = players.find((player) => player.seat === first);
  return { players, seat: kept?.seat ?? players[0]?.seat ?? 1 };
}

// req: troop.preview, camp.preview
/** The colour of the player in `seat`, the first player's when nobody has it. */
export function seatColour(players: readonly Player[], seat: Seat): string {
  const player = players.find((candidate) => candidate.seat === seat) ?? players[0];
  return PLAYER_COLOUR_CATALOG[player?.colour ?? "red"].value;
}
