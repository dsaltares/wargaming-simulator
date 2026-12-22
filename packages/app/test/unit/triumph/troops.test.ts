import { TROOP_TYPE_IDS } from "@wargaming/core/triumph/troop.ts";
import { describe, expect, it } from "vitest";
import { TROOPS, troopArtUrl, troopBase } from "#/logic/triumph/troops.ts";

const LIST = [
  ["Open order foot", "archers", "Archers", 20],
  ["Open order foot", "bow-levy", "Bow Levy", 30],
  ["Open order foot", "light-foot", "Light Foot", 20],
  ["Open order foot", "light-spear", "Light Spear", 20],
  ["Open order foot", "rabble", "Rabble", 30],
  ["Open order foot", "raiders", "Raiders", 20],
  ["Open order foot", "skirmishers", "Skirmishers", 20],
  ["Open order foot", "warband", "Warband", 20],
  ["Close order foot", "artillery", "Artillery", 40],
  ["Close order foot", "elite-foot", "Elite Foot", 15],
  ["Close order foot", "heavy-foot", "Heavy Foot", 15],
  ["Close order foot", "horde", "Horde", 40],
  ["Close order foot", "pavisiers", "Pavisiers", 40],
  ["Close order foot", "pike", "Pike", 15],
  ["Close order foot", "spear", "Spear", 15],
  ["Close order foot", "war-wagons", "War Wagons", 40],
  ["Close order foot", "warriors", "Warriors", 15],
  ["Open order mounted", "bad-horse", "Bad Horse", 30],
  ["Open order mounted", "battle-taxi", "Battle Taxi", 40],
  ["Open order mounted", "chariots", "Chariots", 40],
  ["Open order mounted", "elite-cavalry", "Elite Cavalry", 30],
  ["Open order mounted", "horse-bow", "Horse Bow", 30],
  ["Open order mounted", "javelin-cavalry", "Javelin Cavalry", 30],
  ["Open order mounted", "knights", "Knights", 30],
  ["Close order mounted", "cataphracts", "Cataphracts", 40],
  ["Close order mounted", "elephants", "Elephants", 40],
];

describe("the troop catalogue", () => {
  it("[troop.types#list] lists the 26 types in order with their groups, names and depths", () => {
    const listed = TROOP_TYPE_IDS.map((id) => {
      const { group, name, depth } = TROOPS[id];
      return [group, id, name, depth];
    });
    expect(listed).toEqual(LIST);
    expect(Object.keys(TROOPS)).toHaveLength(26);
  });

  it("[troop.types#list] gives every type a rect base 40 mm wide and its depth deep", () => {
    expect(troopBase("spear")).toEqual({ shape: "rect", width: 40, depth: 15 });
    expect(troopBase("knights")).toEqual({ shape: "rect", width: 40, depth: 30 });
    for (const id of TROOP_TYPE_IDS) {
      expect(troopBase(id)).toEqual({ shape: "rect", width: 40, depth: TROOPS[id].depth });
    }
  });

  it("[troop.art-files] finds a type's art, and its general's, under public/triumph/", () => {
    expect(troopArtUrl({ type: "knights" })).toBe("/triumph/knights.webp");
    expect(troopArtUrl({ type: "war-wagons", general: true })).toBe(
      "/triumph/war-wagons-general.webp",
    );
  });
});
