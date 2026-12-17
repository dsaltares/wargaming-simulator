import { z } from "zod";
import { closeOrderUnitHolding } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import { PositionSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { moveGroup, withGroupMoved } from "#/model/placement.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.command-model
/** Move stands as one group: the IDs of every stand and the requested offset in mm (unclamped). */
export const StandsMoveSchema = z.strictObject({
  type: z.literal("stands.move"),
  args: z.strictObject({ standIds: z.array(EntityIdSchema), by: PositionSchema }),
});
export type StandsMove = z.infer<typeof StandsMoveSchema>;

// req: state.move-group
/** Moves every listed stand by `args.by`, clamped to the table and ending short of an overlap. */
export function apply(state: GameState, args: StandsMove["args"]): CommandResult {
  if (args.standIds.length === 0 || new Set(args.standIds).size !== args.standIds.length) {
    return commandError("invalid-stand-list", "List each stand to move once, and at least one");
  }
  const missing = args.standIds.find((id) => !state.stands.some((stand) => stand.id === id));
  if (missing !== undefined) {
    return commandError("stand-not-found", `No stand with ID ${missing}`);
  }
  // req: state.close-order
  const held = args.standIds.find((id) => closeOrderUnitHolding(state, id) !== undefined);
  if (held !== undefined) {
    return commandError("stand-in-close-order", `Stand ${held} is held in close order`);
  }
  // req: state.command-errors
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const by = PositionSchema.safeParse(args.by);
  if (!by.success) {
    return commandError(
      "invalid-position",
      `Offset must be a multiple of 0.1 mm: ${z.prettifyError(by.error)}`,
    );
  }
  const delta = moveGroup(state, args.standIds, by.data);
  return { ok: true, state: withGroupMoved(state, args.standIds, delta) };
}
