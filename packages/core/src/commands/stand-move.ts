import { z } from "zod";
import { clampStandPosition } from "../model/clamp.ts";
import type { GameState } from "../model/game-state.ts";
import { PointSchema } from "../model/geometry.ts";
import { EntityIdSchema } from "../model/ids.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.command-model
/** Move a stand: its ID and the requested centre position in mm (the player's intent, unclamped). */
export const StandMoveSchema = z.strictObject({
  type: z.literal("stand.move"),
  args: z.strictObject({ standId: EntityIdSchema, to: PointSchema }),
});
export type StandMove = z.infer<typeof StandMoveSchema>;

// req: state.move-stand
/** Centres the stand at `args.to`, clamped so its base stays on the table. */
export function apply(state: GameState, args: StandMove["args"]): CommandResult {
  // req: state.command-errors
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const to = PointSchema.safeParse(args.to);
  if (!to.success) {
    return commandError(
      "invalid-position",
      `Position must be whole millimetres: ${z.prettifyError(to.error)}`,
    );
  }
  const stand = state.stands.find(({ id }) => id === args.standId);
  if (stand === undefined) {
    return commandError("stand-not-found", `No stand with ID ${args.standId}`);
  }
  const position = clampStandPosition(state.table, stand, to.data);
  return {
    ok: true,
    state: {
      ...state,
      stands: state.stands.map((s) => (s === stand ? { ...s, position } : s)),
    },
  };
}
