import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useStore } from "zustand/react";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/** The Tokens panel's view state: page-lived, never persisted, never in the game (design §7). */
export type TokensView = {
  open: boolean;
  /** The stand whose wound row the pointer is over; null with the panel closed. */
  focus: EntityId | null;
};

export type TokensStore = ReadableStore<TokensView> & {
  toggle(): void;
  setFocus(focus: EntityId | null): void;
};

// req: token.panel
export function createTokensStore(): TokensStore {
  const { read, set } = createViewStore<TokensView>({ open: false, focus: null });
  return {
    ...read,
    toggle: () => set({ open: !read.getState().open, focus: null }),
    setFocus: (focus) => set({ focus: read.getState().open ? focus : null }),
  };
}

// req: token.panel-focus
export function useIsFocused(tokens: TokensStore, id: EntityId): boolean {
  return useStore(tokens, ({ focus }) => focus === id);
}

// req: token.panel
export function useTokensOpen(tokens: TokensStore): boolean {
  return useStore(tokens, ({ open }) => open);
}
