import type { GameState } from "#/model/game-state.ts";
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
