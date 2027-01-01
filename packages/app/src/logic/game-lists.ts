import { GAME_CATALOGUE, type GameId } from "@wargaming/core/model/game-id.ts";

/** A game as the server lists it. */
export type ListedGame = {
  id: string;
  game: GameId;
  name: string;
  seats: number;
  /** Usernames, in the order they joined. */
  players: string[];
  isPrivate: boolean;
};

export type LobbyLists = { myGames: ListedGame[]; openGames: ListedGame[] };

/** What a row of either list shows, and where it leads. */
export type GameRow = {
  id: string;
  path: string;
  name: string;
  details: string;
  players: string;
  isPrivate: boolean;
};

/** A list under its heading: its rows, and what it reads with none; nothing while it loads. */
export type GameList = { title: string; rows: GameRow[]; empty: string | null };

export const NO_GAMES_OF_MINE = "You aren't in any games yet.";
export const NO_OPEN_GAMES = "No open games. Create one and invite a friend.";

// req: lobby.open-games
// req: lobby.my-games
export function gameRowOf(game: ListedGame): GameRow {
  return {
    id: game.id,
    path: `/games/${game.id}`,
    name: game.name,
    details: `${GAME_CATALOGUE[game.game].name} · ${game.players.length} of ${game.seats} players`,
    players: game.players.join(", "),
    isPrivate: game.isPrivate,
  };
}

function listOf(title: string, games: ListedGame[] | undefined, empty: string): GameList {
  return {
    title,
    rows: (games ?? []).map(gameRowOf),
    empty: games?.length === 0 ? empty : null,
  };
}

// req: lobby.my-games
// req: lobby.open-games
/** "My games" above "Open games"; `undefined` until the server has answered. */
export function gameListsOf(lobby: LobbyLists | undefined): GameList[] {
  return [
    listOf("My games", lobby?.myGames, NO_GAMES_OF_MINE),
    listOf("Open games", lobby?.openGames, NO_OPEN_GAMES),
  ];
}
