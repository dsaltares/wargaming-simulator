import { TOKEN_KINDS } from "@wargaming/core/model/tokens.ts";
import { describe, expect, it } from "vitest";
import { TOKEN_CATALOG } from "#/logic/token-catalog.ts";

describe("the token catalogue", () => {
  it("[token.kinds#catalogue] lists the 12 kinds in catalogue order with their names", () => {
    expect(TOKEN_KINDS.map((kind) => [kind, TOKEN_CATALOG[kind].name])).toEqual([
      ["activated", "Activated"],
      ["pinned", "Pinned"],
      ["suppressed", "Suppressed"],
      ["shaken", "Shaken"],
      ["disordered", "Disordered"],
      ["fleeing", "Fleeing"],
      ["charged", "Charged"],
      ["engaged", "Engaged"],
      ["overwatch", "Overwatch"],
      ["hidden", "Hidden"],
      ["fatigue", "Fatigue"],
      ["objective", "Objective"],
    ]);
    expect(Object.keys(TOKEN_CATALOG)).toEqual([...TOKEN_KINDS]);
  });

  it("[token.kinds#catalogue] gives the 12 kinds distinct colours and distinct glyphs", () => {
    const entries = TOKEN_KINDS.map((kind) => TOKEN_CATALOG[kind]);

    expect(new Set(entries.map(({ colour }) => colour.toLowerCase())).size).toBe(12);
    expect(new Set(entries.map(({ glyph }) => glyph)).size).toBe(12);
    for (const { colour, glyph } of entries) {
      expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      expect(glyph).toMatch(/^M[\d\s.,MLHVCSQTAZmlhvcsqtaz-]+$/);
    }
  });
});
