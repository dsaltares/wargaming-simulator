import { useStore } from "zustand/react";
import type { CurrentCard } from "#/logic/triumph/terrain-cards.ts";
import { createViewStore, type ReadableStore } from "#/renderer/view-store.ts";

/** The current terrain card and whether it is shown on the table: view state, kept in memory only. */
export type TerrainCardState = { card: CurrentCard | null; shown: boolean };

export type TerrainCardStore = ReadableStore<TerrainCardState> & {
  setCard(card: CurrentCard): void;
  setShown(shown: boolean): void;
  /** No card, not shown: as in a new game. */
  clear(): void;
};

const NO_CARD: TerrainCardState = { card: null, shown: false };

// req: card.dialog
export function createTerrainCardStore(): TerrainCardStore {
  const { read, set } = createViewStore(NO_CARD);
  return {
    ...read,
    setCard: (card) => set({ card }),
    setShown: (shown) => set({ shown }),
    clear: () => set(NO_CARD),
  };
}

// req: card.dialog
export function useTerrainCard(cards: TerrainCardStore): TerrainCardState {
  return useStore(cards);
}
