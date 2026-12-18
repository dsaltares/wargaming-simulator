import { z } from "zod";
import { type GameState, idsInUse } from "#/model/game-state.ts";
import { PointSchema } from "#/model/geometry.ts";
import { LooseTokenSchema, withLooseTokens } from "#/model/loose-tokens.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { onTable } from "./terrain-checks.ts";

// req: loose.commands
/** Add a loose token: the whole token, its ID and number included. */
export const LooseAddSchema = z.strictObject({
  type: z.literal("loose.add"),
  args: z.strictObject({ token: LooseTokenSchema }),
});
export type LooseAdd = z.infer<typeof LooseAddSchema>;

// req: loose.add
// req: loose.unique-ids
/** Appends the token to `looseTokens` if its ID is new and its position is on the table. */
export function apply(state: GameState, { token }: LooseAdd["args"]): CommandResult {
  if (idsInUse(state).has(token.id)) {
    return commandError("duplicate-id", `The ID ${token.id} is already in use`);
  }
  // req: state.command-errors
  // A command built in code skips the schema (state.integers), so apply checks the position.
  if (!PointSchema.safeParse(token.position).success) {
    return commandError("invalid-position", "Position must be whole millimetres");
  }
  if (!onTable(state.table, token.position)) {
    return commandError("off-table", "A loose token's position must lie on the table");
  }
  return { ok: true, state: withLooseTokens(state, [...(state.looseTokens ?? []), token]) };
}
