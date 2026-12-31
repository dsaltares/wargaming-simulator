import { encodeGameFile } from "@wargaming/core/game-file.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { terrainCardsFit } from "#/logic/triumph/terrain-cards.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createDiceStore } from "#/renderer/dice-store.ts";
import { createLastPlayerStore } from "#/renderer/last-player-store.ts";
import { createMeasureStore } from "#/renderer/measure-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { createTerrainStore } from "#/renderer/terrain-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { createAppStore } from "#/shell/app-store.ts";
import { type GameActionStores, loadGame, newGame } from "#/shell/game-actions.ts";

function newTriumphGame() {
  let next = 0;
  return newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
}

/** A Triumph! game's stores with card 1 drawn and shown on the table. */
function withCardShown(): GameActionStores {
  const store = createAppStore(newTriumphGame());
  const terrainCard = createTerrainCardStore();
  terrainCard.setCard({ number: 1, turned: false });
  terrainCard.setShown(true);
  return {
    store,
    camera: createCameraStore(),
    selection: createSelectionStore(),
    measure: createMeasureStore(store.getState),
    terrain: createTerrainStore(),
    dice: createDiceStore(),
    lastPlayer: createLastPlayerStore(),
    terrainCard,
  };
}

describe("the terrain card store", () => {
  it("[card.dialog#draw] starts without a card, keeps the card and the choice to show it, and clears both", () => {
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

  it("[card.dialog#draw] is empty after a new game", () => {
    const stores = withCardShown();

    newGame(stores, newTriumphGame());

    expect(stores.terrainCard.getState()).toEqual({ card: null, shown: false });
  });

  it("[card.dialog#draw] is empty after a game file is loaded", async () => {
    const stores = withCardShown();
    const text = encodeGameFile(stores.store.getHistory());
    const refused: string[] = [];
    const files = {
      download: () => undefined,
      pick: () => Promise.resolve({ name: "game.json", text }),
      now: () => new Date(2026, 11, 23, 9, 0),
    };

    await loadGame(stores, files, (message) => refused.push(message));

    expect(refused).toEqual([]);
    expect(stores.terrainCard.getState()).toEqual({ card: null, shown: false });
  });
});

describe("terrainCardsFit", () => {
  it("[pack.table-menu#items] offers the cards in Triumph! only, enabled on the 960 × 640 mm table", () => {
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
