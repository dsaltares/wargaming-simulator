import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { TokenKindSchema, tokenCount, withToken } from "#/model/tokens.ts";
import type { CommandResult } from "./command-result.ts";

// req: token.commands
export const TokensClearSchema = z.strictObject({
  type: z.literal("tokens.clear"),
  args: z.strictObject({ kind: TokenKindSchema }),
});
export type TokensClear = z.infer<typeof TokensClearSchema>;

// req: token.clear
export function apply(state: GameState, { kind }: TokensClear["args"]): CommandResult {
  return {
    ok: true,
    state: {
      ...state,
      units: state.units.map((unit) =>
        tokenCount(unit, kind) > 0 ? withToken(unit, kind, 0) : unit,
      ),
    },
  };
}
