import { z } from "zod";
import { GAME_CATALOGUE, GAME_IDS, type GameId } from "./game-id.ts";

export const GAME_NAME_MESSAGE = "Use at most 40 characters";
export const GAME_PASSWORD_MESSAGE = "Use 4 to 64 characters";
export const GAME_SEATS_MESSAGE = "This game can't have that many players";
export const GAME_LIMIT_MESSAGE = "You can be in 20 games at once. Finish or leave one first.";

export const MAX_GAME_NAME_LENGTH = 40;
export const MIN_ONLINE_SEATS = 2;
// req: lobby.limit
export const MAX_GAMES_PER_PLAYER = 20;

// req: lobby.name
/** A game's name as typed: trimmed, and empty when the game is to be called after its first player. */
export const GameNameSchema = z.string().trim().max(MAX_GAME_NAME_LENGTH, GAME_NAME_MESSAGE);

// req: lobby.private
/** A private game's password, kept exactly as typed. */
export const GamePasswordSchema = z
  .string()
  .min(4, GAME_PASSWORD_MESSAGE)
  .max(64, GAME_PASSWORD_MESSAGE);

// req: lobby.create-players
/** The numbers of seats an online game of `game` may have: its pack's limits, but never fewer than 2. */
export function onlineSeats(game: GameId): number[] {
  const { min, max } = GAME_CATALOGUE[game].players;
  const first = Math.max(min, MIN_ONLINE_SEATS);
  return Array.from({ length: Math.max(0, max - first + 1) }, (_, index) => first + index);
}

// req: lobby.create
// req: lobby.create-players
// req: lobby.private
/** "Create game": a game without `password` is public. */
export const CreateGameInputSchema = z
  .strictObject({
    game: z.enum(GAME_IDS),
    name: GameNameSchema.optional(),
    seats: z.int(),
    password: GamePasswordSchema.optional(),
  })
  .refine(({ game, seats }) => onlineSeats(game).includes(seats), {
    message: GAME_SEATS_MESSAGE,
    path: ["seats"],
  });

export type CreateGameInput = z.output<typeof CreateGameInputSchema>;

// req: lobby.access
/** A game's page: its ID, and the invite's secret when the address holds one. */
export const GameInputSchema = z.strictObject({
  id: z.string(),
  invite: z.string().optional(),
});

// req: lobby.join
// req: lobby.invite
/** "Join": a private game needs its password or the invite's secret. */
export const JoinInputSchema = z.strictObject({
  id: z.string(),
  password: z.string().optional(),
  invite: z.string().optional(),
});

// req: lobby.leave
export const LeaveInputSchema = z.strictObject({ id: z.string() });

/** A game's name: the one given, or one after the player who has been in it longest. */
export function gameName(name: string | null, firstPlayer: string): string {
  return name ?? `${firstPlayer}'s game`;
}
