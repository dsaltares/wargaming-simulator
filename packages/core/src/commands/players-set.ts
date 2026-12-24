import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { PlayersSchema, seatOfUnit, withPlayers } from "#/model/players.ts";
import { type CommandResult, commandError } from "./command-result.ts";

// req: player.commands
/** Set the game's players: the whole list, in order, the default players included. */
export const PlayersSetSchema = z.strictObject({
  type: z.literal("players.set"),
  args: z.strictObject({ players: PlayersSchema }),
});
export type PlayersSet = z.infer<typeof PlayersSetSchema>;

// req: player.set
/** Replaces the players; every unit keeps its seat, so one whose seat is dropped fails it. */
export function apply(state: GameState, args: PlayersSet["args"]): CommandResult {
  const seats = new Set(args.players.map(({ seat }) => seat));
  const stranded = state.units.find((unit) => !seats.has(seatOfUnit(unit)));
  if (stranded !== undefined) {
    return commandError(
      "player-has-units",
      `The player in seat ${seatOfUnit(stranded)} has units, such as ${stranded.id}`,
    );
  }
  // req: army.players
  const armyLeft = state.armies?.find(({ seat }) => !seats.has(seat));
  if (armyLeft !== undefined) {
    return commandError(
      "player-has-units",
      `The player in seat ${armyLeft.seat} has an army off the table`,
    );
  }
  return { ok: true, state: withPlayers(state, args.players) };
}
