import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { type EntityId, EntityIdSchema } from "#/model/ids.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.unit-commands
/** Remove units: the IDs of every unit to remove, with all its stands. */
export const UnitsRemoveSchema = z.strictObject({
  type: z.literal("units.remove"),
  args: z.strictObject({ unitIds: z.array(EntityIdSchema) }),
});
export type UnitsRemove = z.infer<typeof UnitsRemoveSchema>;

// req: state.remove-units
/** Why the units can't be removed: none, one listed twice, or one that isn't in the game. */
export function unitListError(
  state: GameState,
  unitIds: readonly EntityId[],
): CommandResult | undefined {
  if (unitIds.length === 0 || new Set(unitIds).size !== unitIds.length) {
    return commandError("invalid-unit-list", "List each unit to remove once, and at least one");
  }
  const missing = unitIds.find((id) => !state.units.some((unit) => unit.id === id));
  return missing === undefined
    ? undefined
    : commandError("unit-not-found", `No unit with ID ${missing}`);
}

// req: state.remove-units
/** Removes every listed unit and its stands, keeping the rest in order; on any error, nothing. */
export function apply(state: GameState, args: UnitsRemove["args"]): CommandResult {
  const invalid = unitListError(state, args.unitIds);
  if (invalid !== undefined) {
    return invalid;
  }
  const listed = new Set(args.unitIds);
  const removedStands = new Set(
    state.units.filter(({ id }) => listed.has(id)).flatMap(({ standIds }) => standIds),
  );
  return {
    ok: true,
    state: {
      ...state,
      stands: state.stands.filter(({ id }) => !removedStands.has(id)),
      units: state.units.filter(({ id }) => !listed.has(id)),
    },
  };
}
