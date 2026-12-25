import { z } from "zod";
import { clampStandPosition } from "#/model/clamp.ts";
import type { GameState } from "#/model/game-state.ts";
import { PositionSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { moveGroup, withGroupMoved } from "#/model/placement.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { freeStand } from "./stand-checks.ts";

// req: state.command-model
/** Move a stand: its ID and the requested centre position in mm (the player's intent, unclamped). */
export const StandMoveSchema = z.strictObject({
  type: z.literal("stand.move"),
  args: z.strictObject({ standId: EntityIdSchema, to: PositionSchema }),
});
export type StandMove = z.infer<typeof StandMoveSchema>;

// req: state.move-stand
/** Centres the stand at `args.to`, clamped so its base stays on the table, ending short of an overlap. */
export function apply(state: GameState, args: StandMove["args"]): CommandResult {
  // req: state.command-errors
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const to = PositionSchema.safeParse(args.to);
  if (!to.success) {
    return commandError(
      "invalid-position",
      `Position must be a multiple of 0.1 mm: ${z.prettifyError(to.error)}`,
    );
  }
  const found = freeStand(state, args.standId);
  if ("invalid" in found) {
    return found.invalid;
  }
  const { stand } = found;
  const target = clampStandPosition(state.table, stand, to.data);
  const by = { x: target.x - stand.position.x, y: target.y - stand.position.y };
  const delta = moveGroup(state, [stand.id], by);
  return { ok: true, state: withGroupMoved(state, [stand.id], delta) };
}
