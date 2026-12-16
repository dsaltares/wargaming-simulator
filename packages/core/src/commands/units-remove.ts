import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.unit-commands
/** Remove units: the IDs of every unit to remove, with all its stands. */
export const UnitsRemoveSchema = z.strictObject({
  type: z.literal("units.remove"),
  args: z.strictObject({ unitIds: z.array(EntityIdSchema) }),
});
export type UnitsRemove = z.infer<typeof UnitsRemoveSchema>;

// req: state.remove-units
/** Removes every listed unit and its stands, keeping the rest in order; on any error, nothing. */
export function apply(state: GameState, args: UnitsRemove["args"]): CommandResult {
  const listed = new Set(args.unitIds);
  if (listed.size === 0 || listed.size !== args.unitIds.length) {
    return commandError("invalid-unit-list", "List each unit to remove once, and at least one");
  }
  const missing = args.unitIds.find((id) => !state.units.some((unit) => unit.id === id));
  if (missing !== undefined) {
    return commandError("unit-not-found", `No unit with ID ${missing}`);
  }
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
