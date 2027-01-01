import { describe, expect, it } from "vitest";
import {
  gameListsOf,
  type ListedGame,
  NO_GAMES_OF_MINE,
  NO_OPEN_GAMES,
} from "#/logic/game-lists.ts";

const DUEL: ListedGame = {
  id: "duel",
  game: "triumph",
  name: "Duel",
  seats: 2,
  players: ["Ana"],
  isPrivate: true,
};
const SKIRMISH: ListedGame = {
  id: "skirmish",
  game: "generic",
  name: "Skirmish",
  seats: 3,
  players: ["Ana", "Bo"],
  isPrivate: false,
};

describe("the games page's lists", () => {
  it('[lobby.open-games#rows] "Duel" with Triumph!, Ana, 1 of 2 players and the lock, then "Skirmish" with Generic, Ana, Bo, 2 of 3 players and no lock', () => {
    const [, open] = gameListsOf({ myGames: [], openGames: [DUEL, SKIRMISH] });

    expect(open).toEqual({
      title: "Open games",
      empty: null,
      rows: [
        {
          id: "duel",
          path: "/games/duel",
          name: "Duel",
          details: "Triumph! · 1 of 2 players",
          players: "Ana",
          isPrivate: true,
        },
        {
          id: "skirmish",
          path: "/games/skirmish",
          name: "Skirmish",
          details: "Generic · 2 of 3 players",
          players: "Ana, Bo",
          isPrivate: false,
        },
      ],
    });
  });

  it(`[lobby.open-games#empty] with no open games, "Open games" reads "${NO_OPEN_GAMES}"`, () => {
    const [mine, open] = gameListsOf({ myGames: [DUEL], openGames: [] });

    expect(open).toEqual({ title: "Open games", rows: [], empty: NO_OPEN_GAMES });
    expect(mine?.rows.map(({ name }) => name)).toEqual(["Duel"]);
    expect(mine?.empty).toBeNull();
  });

  it(`[lobby.my-games#empty] a player in no game reads "${NO_GAMES_OF_MINE}" under "My games"`, () => {
    const [mine] = gameListsOf({ myGames: [], openGames: [DUEL] });

    expect(mine).toEqual({ title: "My games", rows: [], empty: NO_GAMES_OF_MINE });
  });

  it('"My games" comes above "Open games", and neither reads as empty while loading', () => {
    expect(gameListsOf(undefined)).toEqual([
      { title: "My games", rows: [], empty: null },
      { title: "Open games", rows: [], empty: null },
    ]);
  });
});
