import { z } from "zod";
import type { CommandResult } from "#/commands/command-result.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { offTableListError, withArmy, withoutGarrisonTokens } from "./army.ts";

// req: army.commands
export const ArmyDiscardSchema = z.strictObject({
  type: z.literal("army.discard"),
  args: z.strictObject({ standIds: z.array(EntityIdSchema) }),
});
export type ArmyDiscard = z.infer<typeof ArmyDiscardSchema>;

// req: army.discard
/** Removes the listed off-table stands from the game; a garrison takes its camp's token with it. */
export function apply(state: GameState, { standIds }: ArmyDiscard["args"]): CommandResult {
  const invalid = offTableListError(state, standIds);
  if (invalid !== undefined) {
    return invalid;
  }
  const listed = new Set(standIds);
  const untokened = withoutGarrisonTokens(state, standIds);
  const discarded = (state.armies ?? []).reduce(
    (next, army) =>
      withArmy(next, { ...army, offTable: army.offTable.filter(({ id }) => !listed.has(id)) }),
    untokened,
  );
  return { ok: true, state: discarded };
}
