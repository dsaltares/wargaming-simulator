import type { GameStore } from "@wargaming/core/game-store.ts";
import { gameOf } from "@wargaming/core/model/game-id.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { useStore } from "zustand/react";
import { createViewStore, type ReadableStore } from "#/renderer/view-store.ts";

/** The "Armies" panel's view state: page-lived, never persisted, never in the game. */
export type ArmiesView = {
  open: boolean;
  /** The player whose part the panel scrolls to next; null once it has. */
  scrollTo: Seat | null;
};

export type ArmiesStore = ReadableStore<ArmiesView> & {
  toggle(): void;
  /** Opens the panel, if it is closed, and scrolls it to the player's part when one is given. */
  show(seat?: Seat): void;
  /** The panel has scrolled to `scrollTo`. */
  scrolled(): void;
};

// req: army.panel, army.card
export function createArmiesStore(): ArmiesStore {
  const { read, set } = createViewStore<ArmiesView>({ open: false, scrollTo: null });
  return {
    ...read,
    toggle: () => set({ open: !read.getState().open, scrollTo: null }),
    show: (seat) => set({ open: true, scrollTo: seat ?? null }),
    scrolled: () => set({ scrollTo: null }),
  };
}

// req: army.panel
/** Closes the panel whenever the game shown isn't Triumph!. */
export function followGame(armies: ArmiesStore, store: GameStore): () => void {
  const closeOutsideTriumph = () => {
    if (armies.getState().open && gameOf(store.getState()) !== "triumph") {
      armies.toggle();
    }
  };
  closeOutsideTriumph();
  return store.subscribe(closeOutsideTriumph);
}

// req: army.panel
export function useArmiesOpen(armies: ArmiesStore): boolean {
  return useStore(armies, ({ open }) => open);
}

// req: army.card
export function useScrollTo(armies: ArmiesStore): Seat | null {
  return useStore(armies, ({ scrollTo }) => scrollTo);
}
