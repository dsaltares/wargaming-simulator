import { ARMY_LISTS, type ArmyList, armyList } from "@wargaming/core/triumph/army-lists.ts";
import { describe, expect, it } from "vitest";
import { listLabel, listSummary, searchLists, searchWords } from "#/logic/triumph/factions.ts";

function list(id: string): ArmyList {
  const found = armyList(id);
  if (found === undefined) {
    throw new Error(`No list ${id}`);
  }
  return found;
}

const names = (lists: readonly ArmyList[]) => lists.map(({ name }) => name);

describe("the faction labels", () => {
  it("[faction.label#dates] reads every form of dates", () => {
    expect(["1a", "64a", "104a", "157d", "263a", "359f"].map((id) => listLabel(list(id)))).toEqual([
      "Early Sumerian (3000–2800 BC)",
      "Later Libyan (664 BC – 70 AD)",
      "Classical Indian (500 BC – 320 AD)",
      "Norman Conquest (1066 AD)",
      "Early Crusader (1096–1128 AD)",
      "California Coastal First Nations (1100–1770 AD)",
    ]);
  });

  it("[faction.label#dates] reads one BC year when the first and last are the same", () => {
    expect(listLabel(list("1d"))).toBe("Great Revolt Sumerian (2250 BC)");
  });
});

describe("the faction search", () => {
  it("[faction.search#words] matches every word in any order, ignoring case and accents", () => {
    expect(names(searchLists("SUMERIAN"))).toEqual([
      "Early Sumerian",
      "Gilgamesh Era Sumerian",
      "Great Revolt Sumerian",
      "Sumerian Successor States",
    ]);
    expect(names(searchLists("lombard alfold"))).toEqual(["Alföld Early Lombard"]);
    expect(searchLists("sumerian norman")).toEqual([]);
  });

  it("[faction.search#words] offers every list in order while nothing but spaces is typed", () => {
    expect(searchLists("")).toEqual(ARMY_LISTS);
    expect(searchLists("   ")).toEqual(ARMY_LISTS);
    expect(searchWords("  ")).toEqual([]);
    expect(searchWords(" Älföld  x ")).toEqual(["alfold", "x"]);
  });

  it("[faction.search#words] filters all 656 lists without a visible delay", () => {
    const start = performance.now();
    for (const text of ["a", "an", "ear", "early sum"]) {
      searchLists(text);
    }
    expect(performance.now() - start).toBeLessThan(100);
  });
});

describe("the faction summary", () => {
  it("[faction.summary#notes] joins ratings with their notes", () => {
    expect(listSummary(list("73c"))).toEqual([
      "Invasion 4 (Under Alexander 335-328 BC); 2 (In Macedonia under Antipater 334-319 BC)",
      "Maneuver 2",
      "Home Arable",
    ]);
  });

  it("[faction.summary#homes] joins topographies with or, and homes with their notes", () => {
    expect(listSummary(list("44b"))[2]).toBe(
      "Home Dry or Delta (728-662 BC); Dry (745-729 and 661-593 BC)",
    );
  });
});
