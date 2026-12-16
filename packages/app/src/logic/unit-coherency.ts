import { inCoherency } from "@wargaming/core/model/coherency.ts";
import { unitStands } from "@wargaming/core/model/formation.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { unitHolding } from "./selection.ts";

type Computed = { members: readonly Stand[]; out: boolean };

// Commands replace a unit or stand only when it changes, so identity is enough to reuse a result.
const computed = new WeakMap<Unit, Computed>();

function sameMembers(a: readonly Stand[], b: readonly Stand[]): boolean {
  return a.length === b.length && a.every((stand, index) => stand === b[index]);
}

// req: unit.label, unit.coherency-warning
/** Whether the unit is a skirmish unit out of coherency, memoised on the unit and its stands. */
export function isOutOfCoherency(unit: Unit, stands: readonly Stand[]): boolean {
  const members = unitStands(unit, stands);
  const known = computed.get(unit);
  if (known !== undefined && sameMembers(known.members, members)) {
    return known.out;
  }
  const out = !inCoherency(unit, members);
  computed.set(unit, { members, out });
  return out;
}

// req: unit.coherency-warning
/** Whether the stand belongs to a skirmish unit that is out of coherency. */
export function isStandWarned(state: GameState, standId: EntityId): boolean {
  const unit = unitHolding(state, standId);
  return unit !== undefined && isOutOfCoherency(unit, state.stands);
}
