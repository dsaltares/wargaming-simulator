import { z } from "zod";
import { type CommandResult, commandError } from "#/commands/command-result.ts";
import { repeatedId } from "#/commands/unit-checks.ts";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { playersOf, seatOfUnit } from "#/model/players.ts";
import { type Seat, SeatSchema } from "#/model/seat.ts";
import { ArmyListSchema, withArmy } from "./army.ts";
import { TroopSchema } from "./troop.ts";

// req: army.commands
export const ArmyImportSchema = z.strictObject({
  type: z.literal("army.import"),
  args: z.strictObject({
    seat: SeatSchema,
    list: ArmyListSchema,
    stands: z.array(z.strictObject({ id: EntityIdSchema, troop: TroopSchema })).min(1),
  }),
});
export type ArmyImport = z.infer<typeof ArmyImportSchema>;

// req: army.import
/** Removes the player's units and army, then gives them `args.list` with `args.stands` in reserve. */
export function apply(state: GameState, { seat, list, stands }: ArmyImport["args"]): CommandResult {
  if (!playersOf(state).some((player) => player.seat === seat)) {
    return commandError("player-not-found", `No player has seat ${seat}`);
  }
  const cleared = withoutPlayersArmy(state, seat);
  const repeated = repeatedId(
    cleared,
    stands.map(({ id }) => id),
  );
  if (repeated !== undefined) {
    return repeated;
  }
  const offTable = stands.map(({ id, troop }) => ({ id, place: "reserve" as const, troop }));
  return { ok: true, state: withArmy(cleared, { seat, list, offTable }) };
}

function withoutPlayersArmy(state: GameState, seat: Seat): GameState {
  const leaving = state.units.filter((unit) => seatOfUnit(unit) === seat);
  const leavingStands = new Set(leaving.flatMap(({ standIds }) => standIds));
  const cleared = {
    ...state,
    stands: state.stands.filter(({ id }) => !leavingStands.has(id)),
    units: state.units.filter((unit) => !leaving.includes(unit)),
  };
  return withArmy(cleared, { seat, offTable: [] });
}
