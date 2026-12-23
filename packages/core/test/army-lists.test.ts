import { describe, expect, it } from "vitest";
import { ARMY_LISTS, ArmyListsSchema, armyList, TOPOGRAPHIES } from "#/triumph/army-lists.ts";

function hasSpaceAtEnds(text: string): boolean {
  return text.length === 0 || text.trim() !== text;
}

function textsOf(list: (typeof ARMY_LISTS)[number]): string[] {
  const notes = [...list.invasion, ...list.maneuver, ...list.home].flatMap((entry) =>
    entry.note === undefined ? [] : [entry.note],
  );
  return [list.name, ...notes];
}

describe("faction.lists", () => {
  it("[faction.lists#all] reads 656 lists from Early Sumerian to California Coastal First Nations", () => {
    expect(ARMY_LISTS).toHaveLength(656);
    expect(ARMY_LISTS[0]).toMatchObject({ id: "1a", name: "Early Sumerian" });
    expect(ARMY_LISTS.at(-1)).toMatchObject({
      id: "359f",
      name: "California Coastal First Nations",
    });
    expect(new Set(ARMY_LISTS.map((list) => list.id)).size).toBe(656);
    expect(new Set(ARMY_LISTS.map((list) => list.name)).size).toBe(656);
  });

  it("[faction.lists#all] has valid years, ratings, topographies, names and notes in every list", () => {
    for (const list of ARMY_LISTS) {
      expect(list.from).toBeLessThanOrEqual(list.to);
      for (const { rating } of [...list.invasion, ...list.maneuver]) {
        expect([0, 1, 2, 3, 4]).toContain(rating);
      }
      for (const topography of list.home.flatMap((home) => home.topographies)) {
        expect(TOPOGRAPHIES).toContain(topography);
      }
      expect(textsOf(list).filter(hasSpaceAtEnds)).toEqual([]);
    }
  });

  it("[faction.lists#all] fails the schema for a malformed entry", () => {
    const malformed = [
      { ...ARMY_LISTS[0], invasion: [{ rating: 5 }] },
      { ...ARMY_LISTS[0], from: -2700, to: -2800 },
      { ...ARMY_LISTS[0], home: [{ topographies: ["coast"] }] },
      { ...ARMY_LISTS[0], name: " Early Sumerian" },
      { ...ARMY_LISTS[0], maneuver: [{ rating: 2, note: "" }] },
      { ...ARMY_LISTS[0], invasion: [] },
      { ...ARMY_LISTS[0], points: 12 },
    ];

    for (const entry of malformed) {
      expect(ArmyListsSchema.safeParse([entry, ...ARMY_LISTS.slice(1)]).success).toBe(false);
    }
    expect(ArmyListsSchema.safeParse([ARMY_LISTS[1], ...ARMY_LISTS.slice(1)]).success).toBe(false);
    expect(ArmyListsSchema.safeParse(ARMY_LISTS.slice(1)).success).toBe(false);
  });

  it("[faction.lists#notes] reads Alexandrian Macedonian with two invasion ratings", () => {
    expect(armyList("73c")).toEqual({
      id: "73c",
      name: "Alexandrian Macedonian",
      from: -335,
      to: -319,
      invasion: [
        { rating: 4, note: "Under Alexander 335-328 BC" },
        { rating: 2, note: "In Macedonia under Antipater 334-319 BC" },
      ],
      maneuver: [{ rating: 2 }],
      home: [{ topographies: ["arable"] }],
    });
  });

  it("[faction.lists#homes] reads Kushite Egyptian with two homes", () => {
    expect(armyList("44b")).toMatchObject({
      name: "Kushite Egyptian",
      home: [
        { topographies: ["dry", "delta"], note: "728-662 BC" },
        { topographies: ["dry"], note: "745-729 and 661-593 BC" },
      ],
    });
  });

  it("[faction.lists#all] finds no list for an unknown ID", () => {
    expect(armyList("999z")).toBeUndefined();
  });
});
