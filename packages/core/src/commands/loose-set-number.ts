import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { type LooseToken, MAX_LOOSE_NUMBER, withLooseTokens } from "#/model/loose-tokens.ts";
import type { CommandResult } from "./command-result.ts";
import { hasLooseToken, looseNotFound } from "./loose-checks.ts";

// req: loose.commands
/** Set a loose token's number: 0 removes it. */
export const LooseSetNumberSchema = z.strictObject({
  type: z.literal("loose.set-number"),
  args: z.strictObject({
    tokenId: EntityIdSchema,
    number: z.int().min(0).max(MAX_LOOSE_NUMBER),
  }),
});
export type LooseSetNumber = z.infer<typeof LooseSetNumberSchema>;

// req: loose.set-number
export function apply(
  state: GameState,
  { tokenId, number }: LooseSetNumber["args"],
): CommandResult {
  if (!hasLooseToken(state, tokenId)) {
    return looseNotFound(tokenId);
  }
  const tokens = (state.looseTokens ?? []).map((token) =>
    token.id === tokenId ? withNumber(token, number) : token,
  );
  return { ok: true, state: withLooseTokens(state, tokens) };
}

function withNumber(token: LooseToken, number: number): LooseToken {
  const { number: _old, ...rest } = token;
  return number === 0 ? rest : { ...rest, number };
}
