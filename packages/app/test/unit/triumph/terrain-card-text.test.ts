import { describe, expect, it } from "vitest";
import { terrainCardText } from "#/logic/triumph/terrain-card-text.ts";

describe("terrainCardText", () => {
  it("[card.art#label] reads card 1 in words", () => {
    expect(terrainCardText({ number: 1, turned: false })).toBe(
      "Terrain card 1. 1: far left box, left side. 2: far right box, near and left sides. 3: near middle box, far and left sides. 4: near left box, near and left sides. 5: near right box, near side. 6: far left box, near side. Stream: far left box, far side, to near left box, near side. Coast: right edge.",
    );
  });

  it("[card.art#label] says a turned card is turned, and reads its turned places", () => {
    expect(terrainCardText({ number: 1, turned: true })).toBe(
      "Terrain card 1, turned. 1: near right box, right side. 2: near left box, far and right sides. 3: far middle box, near and right sides. 4: far right box, far and right sides. 5: far left box, far side. 6: near right box, far side. Stream: near right box, near side, to far right box, far side. Coast: left edge.",
    );
  });
});
