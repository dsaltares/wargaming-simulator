import type { GameState } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { seatOfUnit } from "#/model/players.ts";
import type { Seat } from "#/model/seat.ts";
import { armyOf } from "#/triumph/army.ts";
import { type Troop, withGeneral } from "#/triumph/troop.ts";

export function isGeneral<T extends { troop?: Troop }>(stand: T): stand is T & { troop: Troop } {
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

// req: army.general
function generalsOf(state: GameState, seat: Seat): EntityId[] {
  const onTable = generalsAmong(
    state,
    state.units.filter((unit) => seatOfUnit(unit) === seat),
  );
  const offTable = (armyOf(state, seat)?.offTable ?? []).filter(isGeneral).map(({ id }) => id);
  return [...onTable, ...offTable];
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
  const madeOrdinary = <T extends { id: EntityId; troop?: Troop }>(stand: T): T =>
    ordinary.has(stand.id) && isGeneral(stand) ? withGeneral(stand, { general: false }) : stand;
  const { armies } = state;
  return {
    ...state,
    stands: state.stands.map(madeOrdinary),
    // req: army.general
    ...(armies === undefined
      ? {}
      : {
          armies: armies.map((army) => ({ ...army, offTable: army.offTable.map(madeOrdinary) })),
        }),
  };
}
