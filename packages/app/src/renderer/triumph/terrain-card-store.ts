import { useSyncExternalStore } from "react";
import type { CurrentCard } from "#/logic/triumph/terrain-cards.ts";

/** The current terrain card and whether it is shown on the table: view state, kept in memory only. */
export type TerrainCardState = { card: CurrentCard | null; shown: boolean };

export type TerrainCardStore = {
  getState(): TerrainCardState;
  setCard(card: CurrentCard): void;
  setShown(shown: boolean): void;
  /** No card, not shown: as in a new game. */
  clear(): void;
  /** Called when the state changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

const NO_CARD: TerrainCardState = { card: null, shown: false };

// req: card.dialog
export function createTerrainCardStore(): TerrainCardStore {
  let state = NO_CARD;
  const listeners = new Set<() => void>();
  const set = (next: TerrainCardState) => {
    if (next.card === state.card && next.shown === state.shown) {
      return;
    }
    state = next;
    for (const listener of [...listeners]) {
      listener();
    }
  };
  return {
    getState: () => state,
    setCard: (card) => set({ ...state, card }),
    setShown: (shown) => set({ ...state, shown }),
    clear: () => set(NO_CARD),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// req: card.dialog
export function useTerrainCard(cards: TerrainCardStore): TerrainCardState {
  return useSyncExternalStore(cards.subscribe, cards.getState);
}
