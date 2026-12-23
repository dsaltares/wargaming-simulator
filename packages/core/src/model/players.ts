import { z } from "zod";
import { FactionSchema } from "#/triumph/army-lists.ts";
import type { GameState } from "./game-state.ts";
import { MAX_PLAYERS, type Seat, SeatSchema } from "./seat.ts";
import { type Unit, UnitNameSchema } from "./unit.ts";

// req: player.colours
export const PLAYER_COLOURS = [
  "red",
  "blue",
  "green",
  "purple",
  "orange",
  "pink",
  "brown",
  "grey",
] as const;
export const PlayerColourSchema = z.enum(PLAYER_COLOURS);
export type PlayerColour = z.infer<typeof PlayerColourSchema>;

// req: player.state
export const PlayerSchema = z.strictObject({
  seat: SeatSchema,
  name: UnitNameSchema,
  colour: PlayerColourSchema,
  // req: faction.state
  faction: FactionSchema.optional(),
});
export type Player = z.infer<typeof PlayerSchema>;

const UNIQUE_FIELDS = ["seat", "name", "colour"] as const;

// req: player.state
export const PlayersSchema = z
  .array(PlayerSchema)
  .min(1)
  .max(MAX_PLAYERS)
  .superRefine((players, ctx) => {
    for (const field of UNIQUE_FIELDS) {
      const seen = new Set<unknown>();
      players.forEach((player, index) => {
        if (seen.has(player[field])) {
          ctx.addIssue({ code: "custom", path: [index, field], message: `Repeated ${field}` });
        }
        seen.add(player[field]);
      });
    }
  });

// req: player.default
export const DEFAULT_PLAYERS: readonly Player[] = [
  { seat: 1, name: "Player 1", colour: "red" },
  { seat: 2, name: "Player 2", colour: "blue" },
];

// req: player.default
export const StatePlayersSchema = PlayersSchema.refine((players) => !areDefault(players), {
  message: "The default players are written by leaving out the field",
});

// req: player.default
export function playersOf(state: GameState): readonly Player[] {
  return state.players ?? DEFAULT_PLAYERS;
}

// req: player.unit
export function seatOfUnit(unit: Unit): Seat {
  return unit.player ?? 1;
}

// req: player.unit
export function playerOfUnit(state: GameState, unit: Unit): Player | undefined {
  const seat = seatOfUnit(unit);
  return playersOf(state).find((player) => player.seat === seat);
}

// req: player.default
export function withPlayers(state: GameState, players: readonly Player[]): GameState {
  const { players: _old, ...rest } = state;
  return areDefault(players) ? rest : { ...rest, players: [...players] };
}

// req: player.unit
export function withPlayer(unit: Unit, seat: Seat): Unit {
  const { player: _old, ...rest } = unit;
  return seat === 1 ? rest : { ...rest, player: seat };
}

function areDefault(players: readonly Player[]): boolean {
  return (
    players.length === DEFAULT_PLAYERS.length &&
    players.every((player, index) => {
      const fallback = DEFAULT_PLAYERS[index];
      return (
        player.seat === fallback?.seat &&
        player.name === fallback.name &&
        player.colour === fallback.colour &&
        player.faction === undefined
      );
    })
  );
}
