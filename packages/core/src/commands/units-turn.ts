import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { TurnSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { turnUnitsAboutCentre, withStandsReplaced } from "#/model/placement.ts";
import type { CommandResult } from "./command-result.ts";
import { unitGroupError } from "./unit-checks.ts";

// req: state.unit-commands
/** Turn units together about their centre: their IDs and the turn (the intent). */
export const UnitsTurnSchema = z.strictObject({
  type: z.literal("units.turn"),
  args: z.strictObject({
    unitIds: z.array(EntityIdSchema),
    turn: TurnSchema,
  }),
});
export type UnitsTurn = z.infer<typeof UnitsTurnSchema>;

// req: state.turn-units
// req: state.turn-units-errors
/** Turns every listed unit by `args.turn` about the centre of their wheel frame. */
export function apply(state: GameState, args: UnitsTurn["args"]): CommandResult {
  return (
    unitGroupError(state, args.unitIds, args.turn) ?? {
      ok: true,
      state: withStandsReplaced(state, turnUnitsAboutCentre(state, args.unitIds, args.turn)),
    }
  );
}
