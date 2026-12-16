import { z } from "zod";
import { unitStands } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { placeNewUnit, withStandsReplaced } from "#/model/placement.ts";
import { FormationSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { baseMisfit, formationError } from "./unit-checks.ts";

// req: state.unit-commands
/** Change a unit's formation. */
export const UnitFormationSchema = z.strictObject({
  type: z.literal("unit.formation"),
  args: z.strictObject({ unitId: EntityIdSchema, formation: FormationSchema }),
});
export type UnitFormation = z.infer<typeof UnitFormationSchema>;

// req: state.set-formation
// req: state.placement
/**
 * Sets the unit's formation. Into skirmish no stand moves; into close order the first stand stays
 * put, the rest are laid out from it, and the unit is placed where it overlaps nothing.
 */
export function apply(state: GameState, args: UnitFormation["args"]): CommandResult {
  const unit = state.units.find(({ id }) => id === args.unitId);
  if (unit === undefined) {
    return commandError("unit-not-found", `No unit with ID ${args.unitId}`);
  }
  const reformed = { ...unit, formation: args.formation };
  const invalid = formationError(args.formation) ?? baseMisfit(state, reformed);
  if (invalid !== undefined) {
    return invalid;
  }
  const next = {
    ...state,
    units: state.units.map((other) => (other === unit ? reformed : other)),
  };
  if (reformed.formation.type === "skirmish") {
    return { ok: true, state: next };
  }
  const placed = placeNewUnit(next, reformed, unitStands(reformed, next.stands));
  if (placed === null) {
    return commandError("no-room", "There is no free space on the table for the unit");
  }
  return { ok: true, state: withStandsReplaced(next, placed) };
}
