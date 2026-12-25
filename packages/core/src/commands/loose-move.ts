import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { PointSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { withLooseTokens } from "#/model/loose-tokens.ts";
import type { CommandResult } from "./command-result.ts";
import { checkLooseList } from "./loose-checks.ts";
import { movedByOffset } from "./offset-move.ts";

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
  const result = movedByOffset({
    table: state.table,
    items: state.looseTokens ?? [],
    ids: args.tokenIds,
    by: args.by,
  });
  return "invalid" in result
    ? result.invalid
    : { ok: true, state: withLooseTokens(state, result.moved) };
}
