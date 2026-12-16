import { z } from "zod";
import { FacingSchema } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { rotateUnit } from "#/model/placement.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.unit-commands
/** Turn a unit: its ID and the requested facing in tenths of a degree (the player's intent). */
export const UnitRotateSchema = z.strictObject({
  type: z.literal("unit.rotate"),
  args: z.strictObject({ unitId: EntityIdSchema, facing: FacingSchema }),
});
export type UnitRotate = z.infer<typeof UnitRotateSchema>;

// req: state.rotate-unit
/** Turns the unit about its centre toward `args.facing`, ending at the closest free step. */
export function apply(state: GameState, args: UnitRotate["args"]): CommandResult {
  // A command built in code may carry fractions or out-of-range facings (state.integers).
  if (!FacingSchema.safeParse(args.facing).success) {
    return commandError("invalid-facing", `Facing must be a whole number from 0 to 3599`);
  }
  if (!state.units.some(({ id }) => id === args.unitId)) {
    return commandError("unit-not-found", `No unit with ID ${args.unitId}`);
  }
  const turned = new Map(rotateUnit(state, args.unitId, args.facing).map((s) => [s.id, s]));
  return {
    ok: true,
    state: { ...state, stands: state.stands.map((stand) => turned.get(stand.id) ?? stand) },
  };
}
