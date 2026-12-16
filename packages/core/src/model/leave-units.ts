import { closeOrderMisfit, refill, relayFromSlot0, unitStands } from "./formation.ts";
import type { GameState } from "./game-state.ts";
import type { EntityId } from "./ids.ts";
import { withStandsReplaced } from "./placement.ts";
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
  return losingUnits(state, leaving).reduce(
    (current, unit) => withUnitLosing(current, unit, leaving),
    state,
  );
}

// req: state.slot-span
/** The first close-order unit whose stands left after `leaving` go would not fit its slots. */
export function unitMisfitAfterLeaving(
  state: GameState,
  leaving: ReadonlySet<EntityId>,
): Unit | undefined {
  return losingUnits(state, leaving).find((unit) => {
    if (unit.formation.type !== "close-order") {
      return false;
    }
    const standIds = remainingIds(state, unit, leaving);
    const remaining = unitStands({ ...unit, standIds }, state.stands);
    return closeOrderMisfit(remaining, unit.formation.files);
  });
}

function losingUnits(state: GameState, leaving: ReadonlySet<EntityId>): Unit[] {
  return state.units.filter(({ standIds }) => standIds.some((id) => leaving.has(id)));
}

function remainingIds(state: GameState, unit: Unit, leaving: ReadonlySet<EntityId>): EntityId[] {
  return unit.formation.type === "close-order"
    ? refill(unitStands(unit, state.stands), unit.formation.files, leaving)
    : unit.standIds.filter((id) => !leaving.has(id));
}

function withUnitLosing(state: GameState, unit: Unit, leaving: ReadonlySet<EntityId>): GameState {
  const standIds = remainingIds(state, unit, leaving);
  if (standIds.length === 0) {
    return { ...state, units: state.units.filter(({ id }) => id !== unit.id) };
  }
  const shrunk = { ...unit, standIds };
  const units = state.units.map((other) => (other.id === unit.id ? shrunk : other));
  return reseated({ ...state, units }, unit, shrunk);
}

// req: state.refill
// req: state.relayout
function reseated(state: GameState, before: Unit, after: Unit): GameState {
  if (after.formation.type !== "close-order") {
    return state;
  }
  const relaid = relayFromSlot0(
    unitStands(before, state.stands),
    unitStands(after, state.stands),
    after.formation.files,
  );
  return withStandsReplaced(state, relaid);
}
