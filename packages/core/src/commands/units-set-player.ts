import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { playersOf, withPlayer } from "#/model/players.ts";
import { SeatSchema } from "#/model/seat.ts";
import { withArrivingGenerals } from "#/triumph/generals.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: player.commands
/** Give units to the player in a seat. */
export const UnitsSetPlayerSchema = z.strictObject({
  type: z.literal("units.set-player"),
  args: z.strictObject({ unitIds: z.array(EntityIdSchema), player: SeatSchema }),
});
export type UnitsSetPlayer = z.infer<typeof UnitsSetPlayerSchema>;

// req: player.set-units, troop.transfer-general
/** Makes every listed unit the player's; only generals change among the stands, and no order. */
export function apply(state: GameState, args: UnitsSetPlayer["args"]): CommandResult {
  const { unitIds, player } = args;
  const listed = new Set(unitIds);
  if (listed.size === 0 || listed.size !== unitIds.length) {
    return commandError("invalid-unit-list", "List each unit to hand over once, and at least one");
  }
  const missing = unitIds.find((id) => !state.units.some((unit) => unit.id === id));
  if (missing !== undefined) {
    return commandError("unit-not-found", `No unit with ID ${missing}`);
  }
  if (!playersOf(state).some(({ seat }) => seat === player)) {
    return commandError("player-not-found", `No player has seat ${player}`);
  }
  const led = withArrivingGenerals(state, listed, player);
  return {
    ok: true,
    state: {
      ...led,
      units: led.units.map((unit) => (listed.has(unit.id) ? withPlayer(unit, player) : unit)),
    },
  };
}
