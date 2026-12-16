import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { withStandsLeavingUnits } from "#/model/leave-units.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { leavingMisfit } from "./unit-checks.ts";

// req: state.command-model
/** Remove stands: the IDs of every stand to remove. */
export const StandsRemoveSchema = z.strictObject({
  type: z.literal("stands.remove"),
  args: z.strictObject({ standIds: z.array(EntityIdSchema) }),
});
export type StandsRemove = z.infer<typeof StandsRemoveSchema>;

// req: state.remove-stands
/** Removes every listed stand, keeping the others in order; on any error removes nothing. */
export function apply(state: GameState, args: StandsRemove["args"]): CommandResult {
  const listed = new Set(args.standIds);
  if (listed.size === 0 || listed.size !== args.standIds.length) {
    return commandError("invalid-stand-list", "List each stand to remove once, and at least one");
  }
  const missing = args.standIds.find((id) => !state.stands.some((stand) => stand.id === id));
  if (missing !== undefined) {
    return commandError("stand-not-found", `No stand with ID ${missing}`);
  }
  const misfit = leavingMisfit(state, listed);
  if (misfit !== undefined) {
    return misfit;
  }
  const left = withStandsLeavingUnits(state, listed);
  return { ok: true, state: { ...left, stands: left.stands.filter(({ id }) => !listed.has(id)) } };
}
