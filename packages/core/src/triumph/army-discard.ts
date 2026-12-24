import { z } from "zod";
import { type CommandResult, commandError } from "#/commands/command-result.ts";
import type { GameState } from "#/model/game-state.ts";
import { type EntityId, EntityIdSchema } from "#/model/ids.ts";
import { offTableStandOf, withArmy, withGarrisonToken } from "./army.ts";

// req: army.commands
export const ArmyDiscardSchema = z.strictObject({
  type: z.literal("army.discard"),
  args: z.strictObject({ standIds: z.array(EntityIdSchema) }),
});
export type ArmyDiscard = z.infer<typeof ArmyDiscardSchema>;

// req: army.set-place, army.discard
/** Why the stands can't be moved or dropped: none, one listed twice, or one that isn't off the table. */
export function offTableListError(
  state: GameState,
  standIds: readonly EntityId[],
): CommandResult | undefined {
  if (standIds.length === 0 || new Set(standIds).size !== standIds.length) {
    return commandError("invalid-stand-list", "List each stand once, and at least one");
  }
  const missing = standIds.find((id) => offTableStandOf(state, id) === undefined);
  return missing === undefined
    ? undefined
    : commandError("stand-not-found", `No stand off the table with ID ${missing}`);
}

// req: army.set-place, army.discard
/** The state without the `garrisoned` token of each camp that one of the stands garrisons. */
export function withoutGarrisonTokens(state: GameState, standIds: readonly EntityId[]): GameState {
  return standIds.reduce((next, id) => {
    const camp = offTableStandOf(next, id)?.stand.camp;
    return camp === undefined ? next : withGarrisonToken(next, camp, 0);
  }, state);
}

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
