import { GAME_CATALOGUE, type GameId } from "@wargaming/core/model/game-id.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import { DELETED_PLAYER, resultDate, resultText } from "./result-text.ts";

/** A finished game as the server lists it. */
export type PastGame = { id: string; game: GameId; name: string; result: GameResult };

/** One page of past games as the server answers it. */
export type PastPage = { games: PastGame[] };

/** What a row shows, and where it leads. */
export type PastRow = {
  id: string;
  path: string;
  name: string;
  pack: string;
  result: string;
  date: string;
  players: string;
};

/** The rows so far, and what the list reads with none; nothing while it loads. */
export type PastList = { rows: PastRow[]; empty: string | null };

export const NO_PAST_GAMES = "No past games yet.";
export const SHOW_MORE = "Show more";

// req: past.list
export function pastRowOf({ id, game, name, result }: PastGame, timeZone?: string): PastRow {
  return {
    id,
    path: `/games/${id}`,
    name,
    pack: GAME_CATALOGUE[game].name,
    result: resultText(result),
    date: resultDate(result.finishedAt, timeZone),
    players: result.players.map(({ username }) => username ?? DELETED_PLAYER).join(", "),
  };
}

// req: past.list
/** The pages loaded so far, in order; `undefined` until the server has answered the first. */
export function pastListOf(pages: readonly PastPage[] | undefined, timeZone?: string): PastList {
  const rows = (pages ?? []).flatMap((page) => page.games.map((game) => pastRowOf(game, timeZone)));
  return { rows, empty: pages !== undefined && rows.length === 0 ? NO_PAST_GAMES : null };
}

// req: past.list
/**
 * Where the focus goes once "Show more" has loaded a page: the first row it added when the button is gone, so the
 * focus doesn't fall to the top of the page; otherwise it stays on the button (null).
 */
export function rowToFocusAfterMore(loaded: {
  rowsBefore: number;
  hasMore: boolean;
  failed: boolean;
}): number | null {
  return loaded.hasMore || loaded.failed ? null : loaded.rowsBefore;
}
