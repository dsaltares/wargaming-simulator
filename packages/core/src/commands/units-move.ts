import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { PositionSchema } from "#/model/geometry.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { moveGroup, withGroupMoved } from "#/model/placement.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: state.unit-commands
/** Move units as one group: the IDs of every unit and the requested offset in mm (unclamped). */
export const UnitsMoveSchema = z.strictObject({
  type: z.literal("units.move"),
  args: z.strictObject({ unitIds: z.array(EntityIdSchema), by: PositionSchema }),
});
export type UnitsMove = z.infer<typeof UnitsMoveSchema>;

// req: state.move-units
/** Moves every stand of every listed unit by `args.by`, as `stands.move` moves a group. */
export function apply(state: GameState, args: UnitsMove["args"]): CommandResult {
  if (args.unitIds.length === 0 || new Set(args.unitIds).size !== args.unitIds.length) {
    return commandError("invalid-unit-list", "List each unit to move once, and at least one");
  }
  const listed = new Set(args.unitIds);
  const units = state.units.filter(({ id }) => listed.has(id));
  const missing = args.unitIds.find((id) => !units.some((unit) => unit.id === id));
  if (missing !== undefined) {
    return commandError("unit-not-found", `No unit with ID ${missing}`);
  }
  // A command built in code may carry NaN, Infinity or fractions (state.integers).
  const by = PositionSchema.safeParse(args.by);
  if (!by.success) {
    return commandError(
      "invalid-position",
      `Offset must be a multiple of 0.1 mm: ${z.prettifyError(by.error)}`,
    );
  }
  const members = units.flatMap(({ standIds }) => standIds);
  const delta = moveGroup(state, members, by.data);
  return { ok: true, state: withGroupMoved(state, members, delta) };
}
