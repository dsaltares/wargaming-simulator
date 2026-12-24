import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { okState } from "@wargaming/core/test/fixtures.ts";
import type { Army } from "@wargaming/core/triumph/army.ts";
import { describe, expect, it } from "vitest";
import { type ArmyPart, armyParts, armyRows, NO_ARMY_TEXT } from "#/logic/triumph/army-panel.ts";
import { annAndBo } from "#test/fixtures/triumph-armies.ts";
import { importSample, newTriumphGame, placeGeneral } from "#test/fixtures/triumph-sample.ts";

function imported(): GameState {
  return okState(applyCommand(newTriumphGame(), importSample()));
}

function partOf(game: GameState, index: number): ArmyPart {
  const part = armyParts(game)[index];
  if (part === undefined) {
    throw new Error(`no part ${index}`);
  }
  return part;
}

function headings(part: ArmyPart): string[] {
  return part.kind === "none" ? [] : part.sections.map(({ heading }) => heading);
}

describe('the "Armies" panel', () => {
  it("[army.panel-army#imported] reads the imported list for Player 1 and no army for Player 2", () => {
    const game = imported();

    expect(partOf(game, 0)).toMatchObject({
      kind: "army",
      name: "Player 1",
      listName: "Kish at dawn",
      cards:
        "Battle cards: Deployment Dismounting, Fortified Camp, Sword-Fighting Cavalry, Shower Shooting",
      onTable: "On the table: 0 stands, 0 points",
    });
    expect(headings(partOf(game, 0))).toEqual(["Reserve: 12 stands, 42.5 points"]);
    expect(partOf(game, 1)).toEqual({
      kind: "none",
      seat: 2,
      name: "Player 2",
      text: NO_ARMY_TEXT,
    });
    expect(NO_ARMY_TEXT).toBe('No army. Import a list in "Players…".');
  });

  it("[army.panel-army#imported] after the general is placed it reads 1 stand on the table", () => {
    const game = imported();
    const placed = okState(applyCommand(game, placeGeneral(game)));

    expect(partOf(placed, 0)).toMatchObject({ onTable: "On the table: 1 stand, 5 points" });
    expect(headings(partOf(placed, 0))).toEqual(["Reserve: 11 stands, 37.5 points"]);
  });

  it("[army.panel-rows#sample] the reserve's rows, in order, with their details", () => {
    const part = partOf(imported(), 0);
    const rows = part.kind === "army" ? (part.sections[0]?.rows ?? []) : [];

    expect(rows.map(({ name, count }) => [name, count])).toEqual([
      ["Chariots, general", 1],
      ["Chariots", 2],
      ["Light Foot", 1],
      ["Rabble", 1],
      ["Raiders", 2],
      ["Knights", 3],
      ["Horde", 2],
    ]);
    expect(rows[0]?.details).toBe("Chariots with 2 crew · Battle line · 5 points each");
    expect(rows[5]?.details).toBe("Noble knights · Half battle line · 3.5 points each");
    expect(rows[6]?.details).toBe("Battle line · 2 points each");
    expect(rows.flatMap(({ standIds }) => standIds)).toHaveLength(12);
  });

  it("shows set aside stands and garrisons in their own sections, each garrison in a row of its own", () => {
    const game = annAndBo();
    const [army] = game.armies ?? [];
    const offTable: Army["offTable"] = (army?.offTable ?? []).map((stand, index) => {
      if (index < 2) {
        return { ...stand, place: "aside" };
      }
      return index < 4 ? { ...stand, place: "garrison", camp: `C${index}` } : stand;
    });

    const rows = armyRows(offTable.filter(({ place }) => place === "garrison"));

    expect(rows.map(({ count }) => count)).toEqual([1, 1]);
    expect(
      headings(
        partOf({ ...game, armies: [{ seat: 1, list: { name: "Ur", cards: [] }, offTable }] }, 0),
      ),
    ).toEqual([
      "Reserve: 7 stands, 28 points",
      "Set aside: 2 stands, 8 points",
      "Garrison: 2 stands, 8 points",
    ]);
  });

  it("counts a player's troops on the table without an army, but not their camp", () => {
    const part = partOf(annAndBo(), 1);

    expect(part).toMatchObject({
      kind: "army",
      name: "Bo",
      onTable: "On the table: 1 stand, 4 points",
    });
    expect(part).not.toHaveProperty("listName");
    expect(part).not.toHaveProperty("cards");
    expect(headings(part)).toEqual(["Reserve: 0 stands, 0 points"]);
    expect(partOf(annAndBo(), 0)).toMatchObject({ onTable: "On the table: 3 stands, 12 points" });
  });

  it("keeps unequal troops apart: a general, an ally or another note makes a row", () => {
    const stand = (id: string, troop: Army["offTable"][number]["troop"]) =>
      ({ id, place: "reserve", troop }) as const;
    const rows = armyRows([
      stand("a", { type: "spear" }),
      stand("b", { type: "spear", ally: true }),
      stand("c", { type: "spear" }),
      stand("d", { type: "spear", note: "Hoplites" }),
    ]);

    expect(rows.map(({ count, details }) => [count, details])).toEqual([
      [2, "4 points each"],
      [1, "Ally · 4 points each"],
      [1, "Hoplites · 4 points each"],
    ]);
  });
});
