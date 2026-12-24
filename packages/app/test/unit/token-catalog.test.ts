import { TOKEN_KINDS } from "@wargaming/core/model/tokens.ts";
import { describe, expect, it } from "vitest";
import { TOKEN_CATALOG } from "#/logic/token-catalog.ts";

describe("the token catalogue", () => {
  it("[token.kinds#catalogue] lists the 16 kinds in catalogue order with their names", () => {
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
      ["supported", "Supported"],
      ["screened", "Screened"],
      ["garrisoned", "Garrisoned"],
      ["moved", "Moved"],
    ]);
    expect(Object.keys(TOKEN_CATALOG)).toEqual([...TOKEN_KINDS]);
  });

  it("[token.kinds#catalogue] gives the 16 kinds distinct colours and distinct glyphs", () => {
    const entries = TOKEN_KINDS.map((kind) => TOKEN_CATALOG[kind]);

    expect(new Set(entries.map(({ colour }) => colour.toLowerCase())).size).toBe(16);
    expect(new Set(entries.map(({ glyph }) => glyph)).size).toBe(16);
    for (const { colour, glyph } of entries) {
      expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      expect(glyph).toMatch(/^M[\d\s.,MLHVCSQTAZmlhvcsqtaz-]+$/);
    }
  });

  it("[token.kinds#catalogue] gives every disc at least 3:1 contrast with its white glyph", () => {
    for (const kind of TOKEN_KINDS) {
      expect(contrastWithWhite(TOKEN_CATALOG[kind].colour), kind).toBeGreaterThanOrEqual(3);
    }
  });
});

function contrastWithWhite(hex: string): number {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05);
}
