import { describe, expect, it } from "vitest";
import { terrainCardsFit } from "#/logic/triumph/terrain-cards.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";

describe("the terrain card store", () => {
  it("starts without a card, keeps the card and the choice to show it, and clears both", () => {
    const cards = createTerrainCardStore();
    let changes = 0;
    const unsubscribe = cards.subscribe(() => changes++);
    expect(cards.getState()).toEqual({ card: null, shown: false });

    cards.setCard({ number: 1, turned: false });
    cards.setShown(true);
    cards.setShown(true);
    expect(cards.getState()).toEqual({ card: { number: 1, turned: false }, shown: true });
    expect(changes).toBe(2);

    cards.clear();
    expect(cards.getState()).toEqual({ card: null, shown: false });
    unsubscribe();
    cards.setShown(true);
    expect(changes).toBe(3);
  });
});

describe("terrainCardsFit", () => {
  it("offers the cards in Triumph! only, enabled on the 960 × 640 mm table", () => {
    expect(terrainCardsFit("triumph", { width: 960, depth: 640 })).toEqual({
      offered: true,
      enabled: true,
    });
    expect(terrainCardsFit("triumph", { width: 1200, depth: 640 })).toEqual({
      offered: true,
      enabled: false,
    });
    expect(terrainCardsFit("generic", { width: 960, depth: 640 })).toEqual({
      offered: false,
      enabled: false,
    });
  });
});
