import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { UnitNameSchema } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { nameError } from "./unit-checks.ts";

// req: state.unit-commands
/** Rename a unit. */
export const UnitRenameSchema = z.strictObject({
  type: z.literal("unit.rename"),
  args: z.strictObject({ unitId: EntityIdSchema, name: UnitNameSchema }),
});
export type UnitRename = z.infer<typeof UnitRenameSchema>;

// req: state.rename-unit
export function apply(state: GameState, args: UnitRename["args"]): CommandResult {
  const { unitId, name } = args;
  const invalidName = nameError(name);
  if (invalidName !== undefined) {
    return invalidName;
  }
  if (!state.units.some(({ id }) => id === unitId)) {
    return commandError("unit-not-found", `No unit with ID ${unitId}`);
  }
  return {
    ok: true,
    state: {
      ...state,
      units: state.units.map((unit) => (unit.id === unitId ? { ...unit, name } : unit)),
    },
  };
}
