import { z } from "zod";
import { BaseSchema, FacingSchema } from "../model/base.ts";
import { onTableLimits } from "../model/clamp.ts";
import { type GameState, type Stand, StandSchema } from "../model/game-state.ts";
import { PointSchema } from "../model/geometry.ts";
import { overlapsAnother } from "../model/overlap.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.command-model
/** Add a stand: the whole stand, as in the game state. */
export const StandAddSchema = z.strictObject({
  type: z.literal("stand.add"),
  args: z.strictObject({ stand: StandSchema }),
});
export type StandAdd = z.infer<typeof StandAddSchema>;

// req: state.add-stand
/** Appends `args.stand` to the stands list, if it is valid, on the table and overlaps nothing. */
export function apply(state: GameState, args: StandAdd["args"]): CommandResult {
  const { stand } = args;
  const invalid = invalidStand(state, stand) ?? misplacedStand(state, stand);
  if (invalid !== undefined) {
    return invalid;
  }
  return { ok: true, state: { ...state, stands: [...state.stands, stand] } };
}

// req: state.command-errors
// A command built in code skips the schema (state.integers), so apply checks every field.
function invalidStand(state: GameState, stand: Stand): CommandResult | undefined {
  if (state.stands.some(({ id }) => id === stand.id)) {
    return commandError("duplicate-id", `A stand with ID ${stand.id} already exists`);
  }
  const base = BaseSchema.safeParse(stand.base);
  if (!base.success) {
    return commandError(
      "invalid-base",
      `Base sizes must be whole millimetres above 0: ${z.prettifyError(base.error)}`,
    );
  }
  const position = PointSchema.safeParse(stand.position);
  if (!position.success) {
    return commandError(
      "invalid-position",
      `Position must be whole millimetres: ${z.prettifyError(position.error)}`,
    );
  }
  if (!FacingSchema.safeParse(stand.facing).success) {
    return commandError("invalid-facing", `Facing must be an integer from 0 to 3599`);
  }
  return undefined;
}

function misplacedStand(state: GameState, stand: Stand): CommandResult | undefined {
  const { x, y } = stand.position;
  const limits = onTableLimits(state.table, stand.base, stand.facing);
  if (x < limits.minX || x > limits.maxX || y < limits.minY || y > limits.maxY) {
    return commandError("off-table", `The base at (${x}, ${y}) would not lie on the table`);
  }
  if (overlapsAnother(stand, state.stands)) {
    return commandError("stand-overlap", `The base at (${x}, ${y}) would overlap another stand`);
  }
  return undefined;
}
