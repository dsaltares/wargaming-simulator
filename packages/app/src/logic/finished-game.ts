import { GAME_CATALOGUE, type GameId } from "@wargaming/core/model/game-id.ts";
import { type GameResult, REOPEN_LIMIT_MESSAGE } from "@wargaming/core/model/game-result.ts";
import { DELETED_PLAYER, resultDate, resultText } from "./result-text.ts";

/** A finished game as its player receives it. */
export type FinishedGame = {
  id: string;
  game: GameId;
  name: string;
  result: GameResult;
  /** Whether anyone else still has the game. */
  keptByOthers: boolean;
};

/** What a finished game's page shows. */
export type FinishedDetails = {
  name: string;
  pack: string;
  result: string;
  finished: string;
  /** Deleted players have no name of their own, so they are told apart by their position. */
  players: { position: number; name: string }[];
};

export const REOPEN_QUESTION = "Reopen this game?";
export const REOPEN_EXPLAINED =
  "Its result will be cleared, and everyone still in it can change the table again.";
export const REMOVE_QUESTION = "Remove this game from your games?";
export const REMOVE_KEPT = "You won't see it any more. The other players keep it.";
export const REMOVE_LAST_WARNING = "Nobody else has kept this game, so it will be deleted.";

// req: result.page
export function isFinishedToPlayer<T extends object>(view: T): view is Extract<T, FinishedGame> {
  return "result" in view;
}

// req: result.page
/** "Finished by Ana on 2 January 2027", or "Finished on …" for an abandoned game, in `timeZone` or the browser's. */
export function finishedLineOf(result: GameResult, timeZone?: string): string {
  const date = resultDate(result.finishedAt, timeZone);
  if (result.outcome === "abandoned") {
    return `Finished on ${date}`;
  }
  return `Finished by ${result.finishedBy ?? DELETED_PLAYER} on ${date}`;
}

// req: result.page
// req: result.deleted-player
/** The players it had when it finished, in the order they joined. */
export function finishedDetailsOf(game: FinishedGame, timeZone?: string): FinishedDetails {
  return {
    name: game.name,
    pack: GAME_CATALOGUE[game.game].name,
    result: resultText(game.result),
    finished: finishedLineOf(game.result, timeZone),
    players: game.result.players.map(({ username }, position) => ({
      position,
      name: username ?? DELETED_PLAYER,
    })),
  };
}

// req: result.remove
export function removeWarningOf(game: FinishedGame): string {
  return game.keptByOthers ? REMOVE_KEPT : REMOVE_LAST_WARNING;
}

/** What the server answers to "Reopen". */
export type ReopenAnswer = "reopened" | "too-many-games" | "not-finished" | "not-a-player";

// req: result.reopen
/**
 * The message the dialog keeps showing, or null when it closes and the page shows the game as it now is: reopened,
 * already unfinished, or seen as a visitor.
 */
export function reopenMessageOf(answer: ReopenAnswer | undefined): string | null {
  return answer === "too-many-games" ? REOPEN_LIMIT_MESSAGE : null;
}
