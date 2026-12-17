import { z } from "zod";
import { unitFacing } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { wheelUnits, withStandsReplaced } from "#/model/placement.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// tenths of a degree, positive clockwise
const TurnSchema = z.number().int().min(-1800).max(1800);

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
  if (args.unitIds.length === 0 || new Set(args.unitIds).size !== args.unitIds.length) {
    return commandError("invalid-unit-list", "List each unit to wheel once, and at least one");
  }
  const listed = new Set(args.unitIds);
  const units = state.units.filter(({ id }) => listed.has(id));
  const missing = args.unitIds.find((id) => !units.some((unit) => unit.id === id));
  if (missing !== undefined) {
    return commandError("unit-not-found", `No unit with ID ${missing}`);
  }
  // A command built in code may carry fractions or out-of-range turns (state.integers).
  if (!TurnSchema.safeParse(args.turn).success) {
    return commandError("invalid-turn", "Turn must be a whole number from -1800 to 1800");
  }
  const facings = new Set(units.map((unit) => unitFacing(unit, state.stands)));
  if (facings.size > 1) {
    return commandError("facings-differ", "The units to wheel must all face the same way");
  }
  return {
    ok: true,
    state: withStandsReplaced(state, wheelUnits(state, args.unitIds, args.pivot, args.turn)),
  };
}
