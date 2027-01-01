import type { GameId } from "@wargaming/core/model/game-id.ts";
import {
  type CreateGameInput,
  CreateGameInputSchema,
  GAME_LIMIT_MESSAGE,
  gameName,
  onlineSeats,
} from "@wargaming/core/model/lobby.ts";
import type { z } from "zod";
import {
  FAILED_MESSAGE,
  type FormResult,
  type RequestFailure,
  readForm,
  UNREACHABLE_MESSAGE,
} from "./form.ts";

export type GameAccess = "public" | "private";

/** The "New game" form as the player filled it. */
export type NewGameFields = {
  game: GameId;
  name: string;
  seats: number;
  access: GameAccess;
  /** Kept while "Public" is chosen, so choosing "Private" again shows what was typed. */
  password: string;
};

export type CreateGameFields = z.input<typeof CreateGameInputSchema>;

// req: lobby.create
export const NEW_GAME_DEFAULTS: NewGameFields = {
  game: "generic",
  name: "",
  seats: 2,
  access: "public",
  password: "",
};

// req: lobby.create-players
/** The seats the game is created with: the number chosen if `game` allows it, otherwise its first. */
export function seatsFor(game: GameId, chosen: number): number {
  const choices = onlineSeats(game);
  return choices.includes(chosen) ? chosen : (choices[0] ?? chosen);
}

// req: lobby.name
/** What the empty "Name" field hints: the name the game gets without one. */
export function nameHintOf(username: string): string {
  return gameName(null, username);
}

// req: lobby.create
// req: lobby.private
/** Checks the form with the server's schema; a public game is sent without the password typed before. */
export function readNewGameForm(
  fields: NewGameFields,
): FormResult<CreateGameFields, CreateGameInput> {
  return readForm(CreateGameInputSchema, {
    game: fields.game,
    name: fields.name,
    seats: seatsFor(fields.game, fields.seats),
    ...(fields.access === "private" && { password: fields.password }),
  });
}

// req: lobby.limit
/** The form's message for a game the server refused to create, or a request it didn't answer. */
export function createFailureMessage(failure: RequestFailure): string {
  if (failure.kind === "unreachable") {
    return UNREACHABLE_MESSAGE;
  }
  return failure.status === 409 ? GAME_LIMIT_MESSAGE : FAILED_MESSAGE;
}
