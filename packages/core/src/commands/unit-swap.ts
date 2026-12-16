import { z } from "zod";
import { relayFromSlot0, unitStands } from "#/model/formation.ts";
import type { GameState } from "#/model/game-state.ts";
import { type EntityId, EntityIdSchema } from "#/model/ids.ts";
import { placeNewUnit, withStandsReplaced } from "#/model/placement.ts";
import type { Unit } from "#/model/unit.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { baseMisfit } from "./unit-checks.ts";

// req: state.unit-commands
/** Swap two stands of a close-order unit. */
export const UnitSwapSchema = z.strictObject({
  type: z.literal("unit.swap"),
  args: z.strictObject({ unitId: EntityIdSchema, a: EntityIdSchema, b: EntityIdSchema }),
});
export type UnitSwap = z.infer<typeof UnitSwapSchema>;

// req: state.swap
// req: state.slot-span
// req: state.relayout
// req: state.placement
/**
 * Swaps `a` and `b` in the unit's `standIds`, lays it out again from where slot 0 was and places
 * it where it overlaps nothing.
 */
export function apply(state: GameState, args: UnitSwap["args"]): CommandResult {
  const unit = state.units.find(({ id }) => id === args.unitId);
  if (unit === undefined) {
    return commandError("unit-not-found", `No unit with ID ${args.unitId}`);
  }
  if (unit.formation.type !== "close-order") {
    return commandError("not-close-order", "Only stands of a close-order unit can swap places");
  }
  const swapped = { ...unit, standIds: unit.standIds.map((id) => swappedId(id, args)) };
  const invalid = invalidPair(unit, args.a, args.b) ?? baseMisfit(state, swapped);
  if (invalid !== undefined) {
    return invalid;
  }
  const next = { ...state, units: state.units.map((other) => (other === unit ? swapped : other)) };
  const relaid = relayFromSlot0(
    unitStands(unit, state.stands),
    unitStands(swapped, state.stands),
    unit.formation.files,
  );
  const placed = placeNewUnit(next, swapped, relaid);
  if (placed === null) {
    return commandError("no-room", "There is no free space on the table for the unit");
  }
  return { ok: true, state: withStandsReplaced(next, placed) };
}

// req: state.swap
function invalidPair(unit: Unit, a: EntityId, b: EntityId): CommandResult | undefined {
  const stranger = [a, b].find((id) => !unit.standIds.includes(id));
  if (stranger !== undefined) {
    return commandError("stand-not-in-unit", `Stand ${stranger} is not in unit ${unit.id}`);
  }
  return a === b ? commandError("invalid-stand-list", "Swap two different stands") : undefined;
}

function swappedId(id: EntityId, { a, b }: { a: EntityId; b: EntityId }): EntityId {
  if (id === a) {
    return b;
  }
  return id === b ? a : id;
}
