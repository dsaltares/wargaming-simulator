import { z } from "zod";
import { unitStands } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import { withStandsLeavingUnits } from "#/model/leave-units.ts";
import { placeNewUnit, withStandsReplaced } from "#/model/placement.ts";
import { type Unit, UnitSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { baseMisfit, formationError, leavingMisfit, nameError, repeatedId } from "./unit-checks.ts";

// req: state.unit-commands
/** Group stands into a new unit: the whole unit, naming stands already in the game. */
export const UnitGroupSchema = z.strictObject({
  type: z.literal("unit.group"),
  args: z.strictObject({ unit: UnitSchema }),
});
export type UnitGroup = z.infer<typeof UnitGroupSchema>;

// req: state.group
// req: state.placement
/**
 * Takes the unit's stands out of their units, appends the unit, lays it out if close order and
 * places it where it overlaps nothing.
 */
export function apply(state: GameState, args: UnitGroup["args"]): CommandResult {
  const { unit } = args;
  const invalid = invalidGroup(state, unit);
  if (invalid !== undefined) {
    return invalid;
  }
  const left = withStandsLeavingUnits(state, new Set(unit.standIds));
  const grouped = { ...left, units: [...left.units, unit] };
  const placed = placeNewUnit(grouped, unit, unitStands(unit, grouped.stands));
  if (placed === null) {
    return commandError("no-room", "There is no free space on the table for the new unit");
  }
  return { ok: true, state: withStandsReplaced(grouped, placed) };
}

// req: state.group-errors
function invalidGroup(state: GameState, unit: Unit): CommandResult | undefined {
  const { standIds } = unit;
  if (standIds.length === 0 || new Set(standIds).size !== standIds.length) {
    return commandError("invalid-stand-list", "List each stand to group once, and at least one");
  }
  const missing = standIds.find((id) => !state.stands.some((stand) => stand.id === id));
  if (missing !== undefined) {
    return commandError("stand-not-found", `No stand with ID ${missing}`);
  }
  return (
    repeatedId(state, [unit.id]) ??
    nameError(unit.name) ??
    formationError(unit.formation) ??
    baseMisfit(state, unit) ??
    leavingMisfit(state, new Set(standIds))
  );
}
