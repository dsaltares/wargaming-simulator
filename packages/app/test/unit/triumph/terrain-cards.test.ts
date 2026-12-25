import { describe, expect, it } from "vitest";
import {
  type CardSide,
  TERRAIN_CARDS,
  type TerrainCard,
} from "#/logic/triumph/terrain-card-data.ts";
import {
  boxRect,
  type CardRect,
  cardOf,
  locationRect,
  turned,
} from "#/logic/triumph/terrain-cards.ts";

const SPEC_CARDS = `
1: NW:w NE:sw S:nw SW:sw SE:s NW:s | NW:n SW:s | e
2: SW:w SE:nw NW:w N:sw NE:n NW:ne | NW:n SW:s | e
3: NW:w SE:sw N:se SW:w NE:n SW:e | NW:n SW:s | e
4: NE:n NW:s S:ne SW:s SE:s NW:e | NW:n SW:w | e
5: SE:s SW:e NW:ne N:se NE:n NW:sw | NW:n SW:w | e
6: NE:n SW:sw S:nw NW:nw SE:s SW:n | NW:n SW:w | e
7: SW:w SE:w N:sw SW:n NE:n NE:s | NW:w SW:s | e
8: NW:n NE:s SW:sw N:sw SE:s NE:nw | NW:w SW:s | e
9: SW:w NE:nw N:se NW:sw SE:s SE:n | NW:w SW:s | e
10: SW:w NE:sw NW:sw S:nw SE:s NE:n | NW:w SW:s | e
11: NW:n SW:sw N:sw SE:s NE:n SW:n | NW:w SW:s | e
12: SW:w NW:n SE:s N:se NE:n SW:e | NW:w SW:s | e
13: SE:s NW:e SW:nw S:ne NE:n NE:s | NW:n SW:s | e
14: NE:n SE:sw N:se SE:n NW:w NW:s | NW:n SW:s | e
15: SE:s NE:n NW:nw N:se SW:w SW:e | NW:n SW:s | e
16: NW:w SE:w NW:s S:nw NE:n NE:s | NW:n SW:w | e
17: SW:s NW:nw N:se SE:s NE:n SW:e | NW:n SW:w | e
18: NW:w SW:se SW:nw N:sw NE:n SE:n | NW:n SW:w | e
19: NE:e SW:ne NE:sw NW:n SE:e SE:sw | NE:n SE:s | w
20: SE:e NE:sw SW:s NW:n NE:e S:nw | NE:n SE:s | w
21: SW:s NW:se SE:n SE:se NW:n SW:e | NE:n SE:s | w
22: SW:s NE:w SE:sw SE:n NE:e NW:se | NE:n SE:e | w
23: NW:n SW:s SE:w NE:nw NE:e S:nw | NE:n SE:e | w
24: SE:s NE:nw NW:se SE:n NE:e SW:s | NE:n SE:e | w
25: SE:e NW:n NW:se SE:w NE:e NE:nw | NE:n SE:s | w
26: NE:n SE:sw NW:n SW:n SW:s S:ne | NE:e SE:s | w
27: NE:n SW:n SE:nw NW:ne SW:s S:nw | NE:e SE:s | w
28: NE:n SW:ne NE:s NW:n SE:e N:se | NE:e SE:s | w
29: NE:n NW:se SW:e NW:n SW:s NE:sw | NE:e SE:s | w
30: SE:e NW:e SW:e NE:n NW:n S:ne | NE:e SE:s | w
31: NW:n NE:w SE:se SW:s NE:e S:nw | NE:n SE:s | w
32: SW:s SE:nw NW:s SE:se NW:n NE:e | NE:n SE:s | w
33: NW:n SE:w SE:se NW:s SW:s N:s | NE:n SE:s | w
34: NE:e NW:n SE:n SW:s SE:s N:sw | NE:n SE:e | w
35: SE:s SW:n NW:e NW:n SW:s NE:s | NE:n SE:e | w
36: NE:e SW:n SE:s NW:ne SW:s S:ne | NE:n SE:e | w
`
  .trim()
  .split("\n");

function listed(card: TerrainCard): string {
  const locations = card.locations.map(({ box, sides }) => `${box}:${sides.join("")}`).join(" ");
  const stream = card.stream.map(({ box, side }) => `${box}:${side}`).join(" ");
  return `${card.number}: ${locations} | ${stream} | ${card.coast}`;
}

function edgeOf(rect: CardRect, side: CardSide): number {
  return { n: rect.maxY, s: rect.minY, e: rect.maxX, w: rect.minX }[side];
}

const BOTH_WAYS = TERRAIN_CARDS.flatMap((card) => [card, turned(card)]);

describe("TERRAIN_CARDS", () => {
  it("[card.deck#cards] lists the 36 cards as the spec does", () => {
    expect(TERRAIN_CARDS.map(listed)).toEqual(SPEC_CARDS);
  });

  it("puts the 320 mm boxes on the 960 × 640 table", () => {
    expect(boxRect("NW")).toEqual({ minX: -480, minY: 0, maxX: -160, maxY: 320 });
    expect(boxRect("S")).toEqual({ minX: -160, minY: -320, maxX: 160, maxY: 0 });
    expect(boxRect("SE")).toEqual({ minX: 160, minY: -320, maxX: 480, maxY: 0 });
  });

  it("places every marker inside its box and touching every side given, turned or not", () => {
    const markers = BOTH_WAYS.flatMap((card) =>
      card.locations.map((location, i) => ({ location, rect: locationRect(card, i + 1) })),
    );
    expect(markers).toHaveLength(BOTH_WAYS.length * 6);
    for (const { location, rect } of markers) {
      const box = boxRect(location.box);
      expect(rect.minX).toBeGreaterThanOrEqual(box.minX);
      expect(rect.maxX).toBeLessThanOrEqual(box.maxX);
      expect(rect.minY).toBeGreaterThanOrEqual(box.minY);
      expect(rect.maxY).toBeLessThanOrEqual(box.maxY);
      for (const side of location.sides) {
        expect(edgeOf(rect, side)).toBe(edgeOf(box, side));
      }
    }
  });

  it("puts locations 1 and 5 on one side, on a table edge, as a half disc", () => {
    const table = { minX: -480, minY: -320, maxX: 480, maxY: 320 };
    for (const card of BOTH_WAYS) {
      for (const number of [1, 5]) {
        const [side, ...others] = card.locations[number - 1]?.sides ?? [];
        expect(others).toEqual([]);
        expect(side).toBeDefined();
        const rect = locationRect(card, number);
        expect(edgeOf(rect, side ?? "n")).toBe(edgeOf(table, side ?? "n"));
        const across = [rect.maxX - rect.minX, rect.maxY - rect.minY].sort((a, b) => a - b);
        expect(across).toEqual([60, 120]);
      }
    }
  });

  it("gives card 1's markers the places of the overlay's scenario", () => {
    const card = cardOf({ number: 1, turned: false });
    expect(locationRect(card, 1)).toEqual({ minX: -480, minY: 100, maxX: -420, maxY: 220 });
    expect(locationRect(card, 2)).toEqual({ minX: 160, minY: 0, maxX: 280, maxY: 120 });
    expect(locationRect(card, 3)).toEqual({ minX: -160, minY: -120, maxX: -40, maxY: 0 });
    expect(locationRect(card, 6)).toEqual({ minX: -380, minY: 0, maxX: -260, maxY: 120 });
  });
});

describe("turned", () => {
  it("[card.turn#first] turns card 1 by 180° and back", () => {
    const card = cardOf({ number: 1, turned: false });
    const once = turned(card);
    expect(listed(once)).toBe("1: SE:e SW:ne N:se NE:ne NW:n SE:n | SE:s NE:n | w");
    expect(turned(once)).toEqual(card);
    expect(cardOf({ number: 1, turned: true })).toEqual(once);
  });

  it("gives every card back when turned twice", () => {
    for (const card of TERRAIN_CARDS) {
      expect(turned(turned(card))).toEqual(card);
    }
  });
});
