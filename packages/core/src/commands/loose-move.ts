import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { PointSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { withLooseTokens } from "#/model/loose-tokens.ts";
import { clampTableOffset } from "#/model/table-offset.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { checkLooseList } from "./loose-checks.ts";

// req: loose.commands
/** Move loose tokens together: their IDs and the requested offset in mm (unclamped). */
export const LooseMoveSchema = z.strictObject({
  type: z.literal("loose.move"),
  args: z.strictObject({ tokenIds: z.array(EntityIdSchema), by: PointSchema }),
});
export type LooseMove = z.infer<typeof LooseMoveSchema>;

// req: loose.move
/** Moves every listed token by `args.by`, each axis cut toward 0 to keep them on the table. */
export function apply(state: GameState, args: LooseMove["args"]): CommandResult {
  const invalid = checkLooseList(state, args.tokenIds);
  if (invalid !== undefined) {
    return invalid;
  }
  // req: state.command-errors
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const by = PointSchema.safeParse(args.by);
  if (!by.success) {
    return commandError(
      "invalid-position",
      `Offset must be whole millimetres: ${z.prettifyError(by.error)}`,
    );
  }
  const listed = new Set(args.tokenIds);
  const tokens = state.looseTokens ?? [];
  const moving = tokens.filter(({ id }) => listed.has(id)).map(({ position }) => position);
  const { x, y } = clampTableOffset(state.table, moving, by.data);
  const moved = tokens.map((token) =>
    listed.has(token.id)
      ? { ...token, position: { x: token.position.x + x, y: token.position.y + y } }
      : token,
  );
  return { ok: true, state: withLooseTokens(state, moved) };
}
