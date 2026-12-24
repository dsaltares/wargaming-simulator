import type { GameState } from "#/model/game-state.ts";
import { type Army, campSeatOf, withArmy, withGarrisonToken, withPlace } from "./army.ts";

// req: army.garrison-follow
/** Sends to its player's reserve each garrison whose camp has left the table or changed hands. */
export function withGarrisonsFollowing(state: GameState): GameState {
  return (state.armies ?? []).reduce(withArmyFollowing, state);
}

function withArmyFollowing(state: GameState, army: Army): GameState {
  const stranded = army.offTable.filter(
    ({ camp }) => camp !== undefined && campSeatOf(state, camp) !== army.seat,
  );
  if (stranded.length === 0) {
    return state;
  }
  const untokened = stranded.reduce(
    (next, { camp }) => (camp === undefined ? next : withGarrisonToken(next, camp, 0)),
    state,
  );
  const offTable = army.offTable.map((stand) =>
    stranded.includes(stand) ? withPlace(stand, "reserve") : stand,
  );
  return withArmy(untokened, { ...army, offTable });
}
