import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { TurnSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { wheelUnits, withStandsReplaced } from "#/model/placement.ts";
import type { CommandResult } from "./command-result.ts";
import { unitGroupError } from "./unit-checks.ts";

// req: state.unit-commands
/** Wheel units as one: their IDs, the front corner to turn about and the turn (the intent). */
export const UnitsWheelSchema = z.strictObject({
  type: z.literal("units.wheel"),
  args: z.strictObject({
    unitIds: z.array(EntityIdSchema),
    pivot: z.enum(["left", "right"]),
    turn: TurnSchema,
  }),
});
export type UnitsWheel = z.infer<typeof UnitsWheelSchema>;

// req: state.wheel-units
// req: state.wheel-errors
/** Turns every listed unit by `args.turn` about the `args.pivot` corner of their wheel frame. */
export function apply(state: GameState, args: UnitsWheel["args"]): CommandResult {
  return (
    unitGroupError(state, args.unitIds, args.turn) ?? {
      ok: true,
      state: withStandsReplaced(state, wheelUnits(state, args.unitIds, args.pivot, args.turn)),
    }
  );
}
