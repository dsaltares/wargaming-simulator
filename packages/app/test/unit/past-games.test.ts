import { type GameResult, resultPlayers } from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import {
  NO_PAST_GAMES,
  type PastGame,
  type PastPage,
  pastListOf,
  rowToFocusAfterMore,
} from "#/logic/past-games.ts";

function result(outcome: GameResult["outcome"], finishedAt: string, winners: string[] = []) {
  return {
    outcome,
    players: resultPlayers(["Ana", "Bo"], { type: "won", winners }, "Ana"),
    finishedBy: "Ana",
    finishedAt,
  };
}

const SKIRMISH: PastGame = {
  id: "skirmish",
  game: "generic",
  name: "Skirmish",
  result: result("drawn", "2027-01-02T10:00:00.000Z"),
};
const DUEL: PastGame = {
  id: "duel",
  game: "triumph",
  name: "Duel",
  result: result("won", "2027-01-01T10:00:00.000Z", ["Bo"]),
};

function pastGame(index: number): PastGame {
  return { ...DUEL, id: `game-${index}`, name: `Game ${index}` };
}

function pageOf(from: number, count: number): PastPage {
  return { games: Array.from({ length: count }, (_, index) => pastGame(from + index)) };
}

describe("the list of past games", () => {
  it('[past.list#rows] "Skirmish" with Generic, Draw, 2 January 2027, Ana, Bo, then "Duel" with Triumph!, Bo won, 1 January 2027, Ana, Bo', () => {
    expect(pastListOf([{ games: [SKIRMISH, DUEL] }], "UTC")).toEqual({
      empty: null,
      rows: [
        {
          id: "skirmish",
          path: "/games/skirmish",
          name: "Skirmish",
          pack: "Generic",
          result: "Draw",
          date: "2 January 2027",
          players: "Ana, Bo",
        },
        {
          id: "duel",
          path: "/games/duel",
          name: "Duel",
          pack: "Triumph!",
          result: "Bo won",
          date: "1 January 2027",
          players: "Ana, Bo",
        },
      ],
    });
  });

  it("[past.list#rows] the date is the day in the browser's time zone, and a deleted account reads Deleted player", () => {
    const late: PastGame = {
      ...DUEL,
      result: {
        ...DUEL.result,
        finishedAt: "2027-01-01T23:30:00.000Z",
        players: [{ username: null, won: false, conceded: false }, ...DUEL.result.players],
      },
    };
    const [inMadrid] = pastListOf([{ games: [late] }], "Europe/Madrid").rows;
    const [inNewYork] = pastListOf([{ games: [late] }], "America/New_York").rows;

    expect(inMadrid?.date).toBe("2 January 2027");
    expect(inNewYork?.date).toBe("1 January 2027");
    expect(inMadrid?.players).toBe("Deleted player, Ana, Bo");
  });

  it("[past.list#more] three pages of 50, 50 and 20 make 120 rows, each game once, in order", () => {
    const pages = [pageOf(0, 50), pageOf(50, 50), pageOf(100, 20)];

    expect(pastListOf(pages.slice(0, 1)).rows).toHaveLength(50);
    expect(pastListOf(pages.slice(0, 2)).rows).toHaveLength(100);
    const all = pastListOf(pages).rows.map(({ id }) => id);
    expect(all).toEqual(Array.from({ length: 120 }, (_, index) => `game-${index}`));
  });

  it("[past.list#more] after Show more the focus stays on the button while there are more, and goes to the first new row once it is gone", () => {
    expect(rowToFocusAfterMore({ rowsBefore: 50, hasMore: true, failed: false })).toBeNull();
    expect(rowToFocusAfterMore({ rowsBefore: 100, hasMore: false, failed: false })).toBe(100);
    expect(rowToFocusAfterMore({ rowsBefore: 100, hasMore: true, failed: true })).toBeNull();
  });

  it("[past.list#empty] reads No past games yet. once the server answered with none, and nothing while it loads", () => {
    expect(pastListOf([{ games: [] }])).toEqual({ rows: [], empty: NO_PAST_GAMES });
    expect(pastListOf(undefined)).toEqual({ rows: [], empty: null });
  });
});
