import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { MAX_TOKEN_COUNT, withWounds } from "#/model/tokens.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: token.commands
export const StandSetWoundsSchema = z.strictObject({
  type: z.literal("stand.set-wounds"),
  args: z.strictObject({ standId: EntityIdSchema, wounds: z.int().min(0).max(MAX_TOKEN_COUNT) }),
});
export type StandSetWounds = z.infer<typeof StandSetWoundsSchema>;

// req: token.set-wounds
export function apply(
  state: GameState,
  { standId, wounds }: StandSetWounds["args"],
): CommandResult {
  if (!state.stands.some(({ id }) => id === standId)) {
    return commandError("stand-not-found", `No stand with ID ${standId}`);
  }
  return {
    ok: true,
    state: {
      ...state,
      stands: state.stands.map((stand) =>
        stand.id === standId ? withWounds(stand, wounds) : stand,
      ),
    },
  };
}
