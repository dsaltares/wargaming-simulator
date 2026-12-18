import { AREA_KINDS, LOOSE_KINDS } from "@wargaming/core/model/loose-tokens.ts";
import { describe, expect, it } from "vitest";
import { LOOSE_CATALOG, looseTokenName } from "#/logic/loose-catalog.ts";

describe("the loose catalogue", () => {
  it("[loose.kinds#catalogue] lists the 8 kinds in loose catalogue order with their names", () => {
    expect(LOOSE_KINDS.map((kind) => [kind, LOOSE_CATALOG[kind].name])).toEqual([
      ["objective", "Objective"],
      ["marker", "Marker"],
      ["blast", "Blast"],
      ["fire", "Fire"],
      ["smoke", "Smoke"],
      ["spell", "Spell"],
      ["poison", "Poison"],
      ["rubble", "Rubble"],
    ]);
    expect(Object.keys(LOOSE_CATALOG)).toEqual([...LOOSE_KINDS]);
  });

  it("[loose.kinds#catalogue] gives the 8 kinds distinct colours and distinct glyphs", () => {
    const entries = LOOSE_KINDS.map((kind) => LOOSE_CATALOG[kind]);

    expect(new Set(entries.map(({ colour }) => colour.toLowerCase())).size).toBe(8);
    expect(new Set(entries.map(({ glyph }) => glyph)).size).toBe(8);
    for (const { colour, glyph } of entries) {
      expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      expect(glyph).toMatch(/^M[\d\s.,MLHVCSQTAZmlhvcsqtaz-]+$/);
    }
  });

  it("[loose.kinds#catalogue] makes exactly blast, fire, smoke, spell, poison and rubble area kinds", () => {
    expect(LOOSE_KINDS.filter((kind) => AREA_KINDS.has(kind))).toEqual([
      "blast",
      "fire",
      "smoke",
      "spell",
      "poison",
      "rubble",
    ]);
  });

  it("names a token by its kind, followed by its number when it has one", () => {
    expect(looseTokenName({ kind: "objective", number: 2 })).toBe("Objective 2");
    expect(looseTokenName({ kind: "blast" })).toBe("Blast");
  });
});
