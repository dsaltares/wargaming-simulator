import type { GameState } from "#/model/game-state.ts";
import { playersOf } from "#/model/players.ts";
import type { Seat } from "#/model/seat.ts";
import { armyOf, halfPointsOf } from "./army.ts";

// req: army.lost-points
/** What each lost camp is worth, whatever its kind: 8 points. */
export const LOST_CAMP_HALF_POINTS = 16;

// req: army.lost-section, army.victory
/** The points a player loses before the other meets the victory condition. */
export const VICTORY_LOST_POINTS = 16;

// req: army.lost-points
/** The points the player has lost, in half points: their lost stands and 8 for each lost camp. */
export function lostHalfPoints(state: GameState, seat: Seat): number {
  const army = armyOf(state, seat);
  const stands = (army?.offTable ?? [])
    .filter(({ place }) => place === "lost")
    .reduce((sum, { troop }) => sum + halfPointsOf(troop), 0);
  return stands + (army?.lostCamps?.length ?? 0) * LOST_CAMP_HALF_POINTS;
}

// req: army.victory
/**
 * The seat of the player who meets the victory condition: the other has lost at least 16 points
 * and more than they have. Null unless the game has two players.
 */
export function victorSeat(state: GameState): Seat | null {
  const players = playersOf(state);
  if (players.length !== 2) {
    return null;
  }
  const lost = players.map(({ seat }) => ({ seat, halfPoints: lostHalfPoints(state, seat) }));
  const winner = lost.find(({ halfPoints }) =>
    lost.some(
      (other) => other.halfPoints >= VICTORY_LOST_POINTS * 2 && halfPoints < other.halfPoints,
    ),
  );
  return winner?.seat ?? null;
}
