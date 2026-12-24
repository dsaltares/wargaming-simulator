import { z } from "zod";
import { type CommandResult, commandError } from "#/commands/command-result.ts";
import * as unitAdd from "#/commands/unit-add.ts";
import { UnitAddArgsSchema } from "#/commands/unit-add.ts";
import type { GameState } from "#/model/game-state.ts";
import { seatOfUnit } from "#/model/players.ts";
import { armyOf, reserveOf, withArmy } from "./army.ts";

// req: army.commands
export const ArmyPlaceSchema = z.strictObject({
  type: z.literal("army.place"),
  args: z.strictObject({ units: z.array(UnitAddArgsSchema).min(1) }),
});
export type ArmyPlace = z.infer<typeof ArmyPlaceSchema>;
type PlacedUnit = ArmyPlace["args"]["units"][number];

// req: army.place
/** Takes every stand out of its player's reserve, then adds each unit as `unit.add` does. */
export function apply(state: GameState, { units }: ArmyPlace["args"]): CommandResult {
  const outside = units.flatMap(({ unit, stands }) => {
    const reserve = new Set(reserveOf(state, seatOfUnit(unit)).map(({ id }) => id));
    return stands.filter(({ id }) => !reserve.has(id));
  });
  const [first] = outside;
  if (first !== undefined) {
    return commandError("not-in-reserve", `Stand ${first.id} isn't in its player's reserve`);
  }
  let result: CommandResult = { ok: true, state: units.reduce(withoutPlaced, state) };
  for (const args of units) {
    if (!result.ok) {
      return result;
    }
    result = unitAdd.apply(result.state, args);
  }
  return result;
}

function withoutPlaced(state: GameState, { unit, stands }: PlacedUnit): GameState {
  const seat = seatOfUnit(unit);
  const army = armyOf(state, seat);
  if (army === undefined) {
    return state;
  }
  const placed = new Set(stands.map(({ id }) => id));
  return withArmy(state, { ...army, offTable: army.offTable.filter(({ id }) => !placed.has(id)) });
}
