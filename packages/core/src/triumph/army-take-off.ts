import { z } from "zod";
import type { CommandResult } from "#/commands/command-result.ts";
import * as unitsRemove from "#/commands/units-remove.ts";
import { unitListError } from "#/commands/units-remove.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { seatOfUnit } from "#/model/players.ts";
import type { Unit } from "#/model/unit.ts";
import { armyOf, type OffTableStand, withArmy } from "./army.ts";

// req: army.commands
export const ArmyTakeOffSchema = z.strictObject({
  type: z.literal("army.take-off"),
  args: z.strictObject({
    unitIds: z.array(EntityIdSchema),
    place: z.enum(["reserve", "aside"]),
  }),
});
export type ArmyTakeOff = z.infer<typeof ArmyTakeOffSchema>;

// req: army.take-off
/** Removes the units; each stand with a troop goes to the end of its player's `offTable`. */
export function apply(state: GameState, { unitIds, place }: ArmyTakeOff["args"]): CommandResult {
  const invalid = unitListError(state, unitIds);
  if (invalid !== undefined) {
    return invalid;
  }
  const units = unitIds.flatMap((id) => state.units.filter((unit) => unit.id === id));
  const withStandsOff = units.reduce((next, unit) => withTakenOff(next, unit, place), state);
  return unitsRemove.apply(withStandsOff, { unitIds });
}

function withTakenOff(state: GameState, unit: Unit, place: OffTableStand["place"]): GameState {
  const taken = unit.standIds.flatMap((standId) =>
    state.stands.flatMap(({ id, troop }) =>
      id === standId && troop !== undefined ? [{ id, place, troop }] : [],
    ),
  );
  if (taken.length === 0) {
    return state;
  }
  const seat = seatOfUnit(unit);
  const army = armyOf(state, seat) ?? { seat, offTable: [] };
  return withArmy(state, { ...army, offTable: [...army.offTable, ...taken] });
}
