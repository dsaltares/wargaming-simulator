import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { type EntityId, EntityIdSchema } from "#/model/ids.ts";
import type { Unit } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.command-model
/** Remove stands: the IDs of every stand to remove. */
export const StandsRemoveSchema = z.strictObject({
  type: z.literal("stands.remove"),
  args: z.strictObject({ standIds: z.array(EntityIdSchema) }),
});
export type StandsRemove = z.infer<typeof StandsRemoveSchema>;

// req: state.remove-stands
/** Removes every listed stand, keeping the others in order; on any error removes nothing. */
export function apply(state: GameState, args: StandsRemove["args"]): CommandResult {
  const listed = new Set(args.standIds);
  if (listed.size === 0 || listed.size !== args.standIds.length) {
    return commandError("invalid-stand-list", "List each stand to remove once, and at least one");
  }
  const missing = args.standIds.find((id) => !state.stands.some((stand) => stand.id === id));
  if (missing !== undefined) {
    return commandError("stand-not-found", `No stand with ID ${missing}`);
  }
  return {
    ok: true,
    state: {
      ...state,
      stands: state.stands.filter(({ id }) => !listed.has(id)),
      units: withoutStands(state.units, listed),
    },
  };
}

// req: state.remove-stands
/** Each unit without the removed stands; a unit left with none is dropped. */
function withoutStands(units: readonly Unit[], removed: ReadonlySet<EntityId>): Unit[] {
  return units.flatMap((unit) => {
    if (!unit.standIds.some((id) => removed.has(id))) {
      return [unit];
    }
    const standIds = unit.standIds.filter((id) => !removed.has(id));
    return standIds.length === 0 ? [] : [{ ...unit, standIds }];
  });
}
