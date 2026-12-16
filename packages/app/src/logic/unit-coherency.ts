import { inCoherency } from "@wargaming/core/model/coherency.ts";
import { unitStands } from "@wargaming/core/model/formation.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";

type Computed = { members: readonly Stand[]; out: boolean };

// Commands replace a unit or stand only when it changes, so identity is enough to reuse a result.
const byUnit = new WeakMap<Unit, Computed>();
const warnedByState = new WeakMap<GameState, ReadonlySet<EntityId>>();

function sameMembers(a: readonly Stand[], b: readonly Stand[]): boolean {
  return a.length === b.length && a.every((stand, index) => stand === b[index]);
}

function membersOutOfCoherency(unit: Unit, members: readonly Stand[]): boolean {
  const known = byUnit.get(unit);
  if (known !== undefined && sameMembers(known.members, members)) {
    return known.out;
  }
  const out = !inCoherency(unit, members);
  byUnit.set(unit, { members, out });
  return out;
}

// req: unit.label, unit.coherency-warning
/** Whether the unit is a skirmish unit out of coherency, memoised on the unit and its stands. */
export function isOutOfCoherency(unit: Unit, stands: readonly Stand[]): boolean {
  return membersOutOfCoherency(unit, unitStands(unit, stands));
}

// req: unit.coherency-warning
/** The stands of every out-of-coherency unit, computed once per state. */
function warnedStands(state: GameState): ReadonlySet<EntityId> {
  const known = warnedByState.get(state);
  if (known !== undefined) {
    return known;
  }
  const byId = new Map(state.stands.map((stand) => [stand.id, stand]));
  const warned = new Set<EntityId>();
  for (const unit of state.units) {
    const members = unit.standIds.flatMap((id) => byId.get(id) ?? []);
    if (membersOutOfCoherency(unit, members)) {
      for (const id of unit.standIds) {
        warned.add(id);
      }
    }
  }
  warnedByState.set(state, warned);
  return warned;
}

// req: unit.coherency-warning
/** Whether the stand belongs to a skirmish unit that is out of coherency. */
export function isStandWarned(state: GameState, standId: EntityId): boolean {
  return warnedStands(state).has(standId);
}
