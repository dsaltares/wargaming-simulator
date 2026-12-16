import { z } from "zod";
import { FacingSchema } from "#/model/base.ts";
import { closeOrderUnitHolding } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { rotateStand } from "#/model/placement.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.command-model
/** Turn a stand: its ID and the requested facing in tenths of a degree (the player's intent). */
export const StandRotateSchema = z.strictObject({
  type: z.literal("stand.rotate"),
  args: z.strictObject({ standId: EntityIdSchema, facing: FacingSchema }),
});
export type StandRotate = z.infer<typeof StandRotateSchema>;

// req: state.rotate-stand
/** Turns the stand about its centre toward `args.facing`, ending at the closest free facing. */
export function apply(state: GameState, args: StandRotate["args"]): CommandResult {
  // req: state.command-errors
  // A command built in code may carry fractions or out-of-range facings (state.integers).
  if (!FacingSchema.safeParse(args.facing).success) {
    return commandError("invalid-facing", `Facing must be a whole number from 0 to 3599`);
  }
  const stand = state.stands.find(({ id }) => id === args.standId);
  if (stand === undefined) {
    return commandError("stand-not-found", `No stand with ID ${args.standId}`);
  }
  // req: state.close-order
  if (closeOrderUnitHolding(state, stand.id) !== undefined) {
    return commandError("stand-in-close-order", `Stand ${stand.id} is held in close order`);
  }
  const facing = rotateStand(state, stand.id, args.facing);
  return {
    ok: true,
    state: {
      ...state,
      stands: state.stands.map((other) => (other === stand ? { ...stand, facing } : other)),
    },
  };
}
