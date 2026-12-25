import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { MAX_TOKEN_COUNT, TokenKindSchema, withToken } from "#/model/tokens.ts";
import type { CommandResult } from "./command-result.ts";
import { changeUnit } from "./unit-change.ts";

// req: token.commands
export const UnitSetTokenSchema = z.strictObject({
  type: z.literal("unit.set-token"),
  args: z.strictObject({
    unitId: EntityIdSchema,
    kind: TokenKindSchema,
    count: z.int().min(0).max(MAX_TOKEN_COUNT),
  }),
});
export type UnitSetToken = z.infer<typeof UnitSetTokenSchema>;

// req: token.set-token
export function apply(
  state: GameState,
  { unitId, kind, count }: UnitSetToken["args"],
): CommandResult {
  return changeUnit(state, unitId, (unit) => withToken(unit, kind, count));
}
