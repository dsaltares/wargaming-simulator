import type { GameState, Stand } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { seatOfUnit } from "#/model/players.ts";
import type { Seat } from "#/model/seat.ts";
import { type Troop, withGeneral } from "#/triumph/troop.ts";

export function isGeneral(stand: Stand): stand is Stand & { troop: Troop } {
  return stand.troop?.general === true;
}

// req: troop.one-general
/** Makes every other general of the player in `seat` an ordinary stand. */
export function withOnlyGeneral(state: GameState, seat: Seat, standId: EntityId): GameState {
  const others = generalsOf(state, seat).filter((id) => id !== standId);
  return withOrdinary(state, others);
}

// req: troop.transfer-general
/**
 * Leaves the player in `seat` one general among the listed units they don't have yet, and none if
 * they have one already; call it before the units change hands.
 */
export function withArrivingGenerals(
  state: GameState,
  unitIds: ReadonlySet<EntityId>,
  seat: Seat,
): GameState {
  const arriving = state.units.filter((unit) => unitIds.has(unit.id) && seatOfUnit(unit) !== seat);
  const arrivingGenerals = generalsAmong(state, arriving);
  const kept = generalsOf(state, seat).length > 0 ? 0 : 1;
  return withOrdinary(state, arrivingGenerals.slice(kept));
}

function generalsOf(state: GameState, seat: Seat): EntityId[] {
  return generalsAmong(
    state,
    state.units.filter((unit) => seatOfUnit(unit) === seat),
  );
}

function generalsAmong(state: GameState, units: GameState["units"]): EntityId[] {
  const generals = new Set(state.stands.filter(isGeneral).map(({ id }) => id));
  return units.flatMap(({ standIds }) => standIds.filter((id) => generals.has(id)));
}

function withOrdinary(state: GameState, standIds: readonly EntityId[]): GameState {
  if (standIds.length === 0) {
    return state;
  }
  const ordinary = new Set(standIds);
  return {
    ...state,
    stands: state.stands.map((stand) =>
      ordinary.has(stand.id) && isGeneral(stand) ? withGeneral(stand, false) : stand,
    ),
  };
}
