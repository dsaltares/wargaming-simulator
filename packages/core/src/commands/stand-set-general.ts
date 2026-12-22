import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { withGeneral } from "#/model/troop.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: troop.command
export const StandSetGeneralSchema = z.strictObject({
  type: z.literal("stand.set-general"),
  args: z.strictObject({ standId: EntityIdSchema, general: z.boolean() }),
});
export type StandSetGeneral = z.infer<typeof StandSetGeneralSchema>;

// req: troop.set-general
export function apply(
  state: GameState,
  { standId, general }: StandSetGeneral["args"],
): CommandResult {
  const stand = state.stands.find(({ id }) => id === standId);
  if (stand === undefined) {
    return commandError("stand-not-found", `No stand with ID ${standId}`);
  }
  const { troop } = stand;
  if (troop === undefined) {
    return commandError("no-troop", `Stand ${standId} has no troop type`);
  }
  const changed = withGeneral({ ...stand, troop }, general);
  return {
    ok: true,
    state: { ...state, stands: state.stands.map((other) => (other === stand ? changed : other)) },
  };
}
