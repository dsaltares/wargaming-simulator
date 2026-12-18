import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { withLooseTokens } from "#/model/loose-tokens.ts";
import type { CommandResult } from "./command-result.ts";
import { checkLooseList } from "./loose-checks.ts";

// req: loose.commands
/** Remove loose tokens: the IDs of every token to remove. */
export const LooseRemoveSchema = z.strictObject({
  type: z.literal("loose.remove"),
  args: z.strictObject({ tokenIds: z.array(EntityIdSchema) }),
});
export type LooseRemove = z.infer<typeof LooseRemoveSchema>;

// req: loose.remove
/** Removes every listed token, keeping the others in order; on any error removes nothing. */
export function apply(state: GameState, args: LooseRemove["args"]): CommandResult {
  const invalid = checkLooseList(state, args.tokenIds);
  if (invalid !== undefined) {
    return invalid;
  }
  const listed = new Set(args.tokenIds);
  const kept = (state.looseTokens ?? []).filter(({ id }) => !listed.has(id));
  return { ok: true, state: withLooseTokens(state, kept) };
}
