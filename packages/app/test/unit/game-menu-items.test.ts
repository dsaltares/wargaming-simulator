import { describe, expect, it } from "vitest";
import { gameMenuItems, separatesBefore } from "#/logic/game-menu-items.ts";
import { PACKS } from "#/logic/packs/index.ts";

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
});
