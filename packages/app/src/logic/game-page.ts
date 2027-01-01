import { GAME_CATALOGUE, type GameId } from "@wargaming/core/model/game-id.ts";
import { GAME_LIMIT_MESSAGE } from "@wargaming/core/model/lobby.ts";
import {
  FAILED_MESSAGE,
  type RequestFailure,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "./form.ts";

export const GAME_NOT_FOUND = "Game not found";
export const NOT_AVAILABLE_YET = "Playing together isn't available yet.";
export const COPIED = "Copied";
export const COPY_REFUSED = "Your browser didn't allow copying. Copy this link instead:";
export const GAME_FULL = "This game is full";
export const WRONG_PASSWORD = "Wrong password";
export const LAST_PLAYER_WARNING = "You are the only player, so the game will be deleted.";

/** A game as its page receives it, for a player or a visitor. */
export type ShownGame = {
  id: string;
  game: GameId;
  name: string;
  seats: number;
  /** Usernames, in the order they joined. */
  players: string[];
  isPrivate: boolean;
};

/** What a game's page shows of it to anyone. */
export type GameDetails = { name: string; details: string; players: string[] };

// req: lobby.game-page
export function gameDetailsOf(game: ShownGame): GameDetails {
  const access = game.isPrivate ? "Private" : "Public";
  return {
    name: game.name,
    details: `${GAME_CATALOGUE[game.game].name} · ${access} · ${game.players.length} of ${game.seats} players`,
    players: [...game.players],
  };
}

// req: lobby.game-page
// req: lobby.invite
/** "Copy invite link" shows while a seat is free. */
export function hasFreeSeat(game: ShownGame): boolean {
  return game.players.length < game.seats;
}

// req: lobby.invite
/** The game's invite link, `/games/<id>?invite=<secret>` at the app's address `origin`. */
export function inviteLinkOf(origin: string, id: string, inviteToken: string): string {
  const link = new URL(`/games/${encodeURIComponent(id)}`, origin);
  link.searchParams.set("invite", inviteToken);
  return link.href;
}

// req: lobby.leave
/** What the "Leave" dialog warns of when the player leaving is the last one. */
export function leaveWarningOf(game: ShownGame): string | null {
  return game.players.length <= 1 ? LAST_PLAYER_WARNING : null;
}

// req: lobby.leave
// req: lobby.join
/** The message for a "Leave" or "Join" the server refused, or a request it didn't answer. */
export function gameRequestFailureMessage(failure: RequestFailure): string {
  return failure.kind === "unreachable" ? UNREACHABLE_MESSAGE : FAILED_MESSAGE;
}

/** What the server answers to "Join". */
export type JoinResult =
  "joined" | "full" | "wrong-password" | "too-many-games" | "too-many-attempts" | "not-found";

const JOIN_MESSAGES: Record<Exclude<JoinResult, "joined">, string> = {
  full: GAME_FULL,
  "wrong-password": WRONG_PASSWORD,
  "too-many-games": GAME_LIMIT_MESSAGE,
  "too-many-attempts": TOO_MANY_MESSAGE,
  "not-found": GAME_NOT_FOUND,
};

// req: lobby.join
// req: lobby.join-private
// req: lobby.guesses
// req: lobby.limit
/** The page's message for a "Join" that put nobody in the game. */
export function joinMessageOf(result: Exclude<JoinResult, "joined">): string {
  return JOIN_MESSAGES[result];
}
