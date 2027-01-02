import type { GameResult } from "@wargaming/core/model/game-result.ts";
import { describe, expect, it } from "vitest";
import { gameMenuItems, resultItemsOf, separatesBefore } from "#/logic/game-menu-items.ts";
import { PACKS } from "#/logic/packs/index.ts";

const BO_WON: GameResult = {
  outcome: "won",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: true, conceded: false },
  ],
  finishedBy: "Ana",
  finishedAt: "2027-01-02T10:00:00.000Z",
};

/** The menu at the table of a Generic game, with these players and this result. */
const itemsAt = (players: string[], result: GameResult | null = null) =>
  gameMenuItems(PACKS.generic, { online: true, ...resultItemsOf(players, result) });

describe("the Game menu's items", () => {
  it("[online.menu#items] at the table of a Generic game: Save game, Players…, Table, Units, Theme, Game page and Home", () => {
    expect(gameMenuItems(PACKS.generic, { online: true })).toEqual([
      "Save game",
      "Players…",
      "Table",
      "Units",
      "Theme",
      "Game page",
      "Home",
    ]);
  });

  it("at the table of a Triumph! game: Armies… and no Units, still without New game or Load game…", () => {
    expect(gameMenuItems(PACKS.triumph, { online: true })).toEqual([
      "Save game",
      "Players…",
      "Armies…",
      "Table",
      "Theme",
      "Game page",
      "Home",
    ]);
  });

  it("at /play: New game, Save game and Load game… first, then Home alone at the end", () => {
    expect(gameMenuItems(PACKS.generic, { online: false })).toEqual([
      "New game",
      "Save game",
      "Load game…",
      "Players…",
      "Table",
      "Units",
      "Theme",
      "Home",
    ]);
  });

  it("separates the items that leave the table from the rest", () => {
    const online = gameMenuItems(PACKS.generic, { online: true });
    const solo = gameMenuItems(PACKS.generic, { online: false });

    expect(online.filter((item) => separatesBefore(online, item))).toEqual(["Game page"]);
    expect(solo.filter((item) => separatesBefore(solo, item))).toEqual(["Home"]);
  });

  it("[result.menu#items] with Ana and Bo: Finish game… and Concede… after Theme, and neither once finished", () => {
    expect(itemsAt(["Ana", "Bo"])).toEqual([
      "Save game",
      "Players…",
      "Table",
      "Units",
      "Theme",
      "Finish game…",
      "Concede…",
      "Game page",
      "Home",
    ]);
    expect(itemsAt(["Ana", "Bo"], BO_WON)).toEqual([
      "Save game",
      "Players…",
      "Table",
      "Units",
      "Theme",
      "Game page",
      "Home",
    ]);
  });

  it("[result.menu#joins] neither item with Ana alone, both once Bo joins, and only Finish game… once Cy joins", () => {
    const resultItems = (players: string[]) =>
      itemsAt(players).filter((item) => item === "Finish game…" || item === "Concede…");

    expect(resultItems(["Ana"])).toEqual([]);
    expect(resultItems(["Ana", "Bo"])).toEqual(["Finish game…", "Concede…"]);
    expect(resultItems(["Ana", "Bo", "Cy"])).toEqual(["Finish game…"]);
  });

  it("[result.menu] /play has neither item, whatever it is told", () => {
    expect(gameMenuItems(PACKS.generic, { online: false, finish: true, concede: true })).toEqual(
      gameMenuItems(PACKS.generic, { online: false }),
    );
  });

  it("separates the items that leave the table from those that finish the game", () => {
    const items = itemsAt(["Ana", "Bo"]);

    expect(items.filter((item) => separatesBefore(items, item))).toEqual(["Game page"]);
  });
});
