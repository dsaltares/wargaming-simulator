import type { GameState, Stand } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { placeNewUnit, withStandsReplaced } from "#/model/placement.ts";
import { staggeredLayout } from "#/model/stagger.ts";
import type { Formation, Unit } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { baseMisfit } from "./unit-checks.ts";

type FormationChange = {
  unitId: EntityId;
  formation: Formation;
  /** What is wrong with the command's own arguments. */
  invalid: () => CommandResult | undefined;
  /** The unit's stands where they go; undefined when none moves. */
  layOut: (unit: Unit) => Stand[] | undefined;
};

// req: state.set-formation, state.reform, state.placement
/** Sets the unit's formation, placing it where it overlaps nothing if its stands move. */
export function changeFormation(state: GameState, change: FormationChange): CommandResult {
  const { unitId, formation, invalid, layOut } = change;
  const unit = state.units.find(({ id }) => id === unitId);
  if (unit === undefined) {
    return commandError("unit-not-found", `No unit with ID ${unitId}`);
  }
  const reformed = { ...unit, formation };
  const error = invalid() ?? baseMisfit(state, reformed);
  if (error !== undefined) {
    return error;
  }
  const next = {
    ...state,
    units: state.units.map((other) => (other === unit ? reformed : other)),
  };
  const stands = layOut(unit);
  if (stands === undefined) {
    return { ok: true, state: next };
  }
  const placed = placeNewUnit(next, reformed, stands);
  return placed === null
    ? commandError("no-room", "There is no free space on the table for the unit")
    : { ok: true, state: withStandsReplaced(next, placed) };
}

// req: state.stagger
export function staggered(
  members: readonly Stand[],
  layout: Parameters<typeof staggeredLayout>[1],
): Stand[] {
  const positions = staggeredLayout(members, layout);
  return members.map((stand, i) => ({
    ...stand,
    facing: layout.facing,
    position: positions[i] ?? stand.position,
  }));
}
