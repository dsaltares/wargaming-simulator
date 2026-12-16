import { layoutCloseOrder, refill, unitStands } from "./formation.ts";
import type { GameState } from "./game-state.ts";
import type { EntityId } from "./ids.ts";
import type { Unit } from "./unit.ts";

// req: state.remove-stands
// req: state.refill
/**
 * The state with the stands taken out of their units, which keep them in `stands`: close-order
 * units refill and re-seat from where slot 0 was, and a unit left with no stands is removed.
 */
export function withStandsLeavingUnits(
  state: GameState,
  leaving: ReadonlySet<EntityId>,
): GameState {
  return state.units
    .filter(({ standIds }) => standIds.some((id) => leaving.has(id)))
    .reduce((current, unit) => withUnitLosing(current, unit, leaving), state);
}

function withUnitLosing(state: GameState, unit: Unit, leaving: ReadonlySet<EntityId>): GameState {
  const standIds =
    unit.formation.type === "close-order"
      ? refill(unit, leaving)
      : unit.standIds.filter((id) => !leaving.has(id));
  if (standIds.length === 0) {
    return { ...state, units: state.units.filter(({ id }) => id !== unit.id) };
  }
  const shrunk = { ...unit, standIds };
  const units = state.units.map((other) => (other.id === unit.id ? shrunk : other));
  return reseated({ ...state, units }, unit, shrunk);
}

// req: state.refill
function reseated(state: GameState, before: Unit, after: Unit): GameState {
  if (after.formation.type !== "close-order") {
    return state;
  }
  const [anchor] = unitStands(before, state.stands);
  const [firstId] = after.standIds;
  if (anchor === undefined || anchor.id === firstId) {
    return layoutCloseOrder(state, after);
  }
  const stands = state.stands.map((stand) =>
    stand.id === firstId ? { ...stand, position: anchor.position, facing: anchor.facing } : stand,
  );
  return layoutCloseOrder({ ...state, stands }, after);
}
