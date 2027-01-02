import { GAME_CATALOGUE, type GameId } from "@wargaming/core/model/game-id.ts";
import { FAILED_MESSAGE, type RequestFailure, UNREACHABLE_MESSAGE } from "./form.ts";

export const GAME_NOT_FOUND = "Game not found";
export const GAME_FINISHED = "This game is finished";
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

// req: result.private
/** What someone who isn't in a finished game is sent of it. */
export type FinishedToVisitor = { role: "visitor"; finished: true };

// req: result.private
export function isFinishedToVisitor<T extends object>(
  view: T | FinishedToVisitor,
): view is FinishedToVisitor {
  return "finished" in view && view.finished === true;
}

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
export function leaveWarningOf(game: ShownGame): string | null {
  return game.players.length <= 1 ? LAST_PLAYER_WARNING : null;
}

// req: lobby.leave
// req: lobby.join
export function gameRequestFailureMessage(failure: RequestFailure): string {
  return failure.kind === "unreachable" ? UNREACHABLE_MESSAGE : FAILED_MESSAGE;
}
