import type { EntityId } from "@wargaming/core/model/ids.ts";
import { useCallback, useSyncExternalStore } from "react";

/** The Tokens panel's view state: page-lived, never persisted, never in the game (design §7). */
export type TokensView = {
  open: boolean;
  /** The stand whose wound row the pointer is over; null with the panel closed. */
  focus: EntityId | null;
};

export type TokensStore = {
  getTokens(): TokensView;
  toggle(): void;
  setFocus(focus: EntityId | null): void;
  /** Called when the view state changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: token.panel
export function createTokensStore(): TokensStore {
  let state: TokensView = { open: false, focus: null };
  const listeners = new Set<() => void>();
  const set = (next: TokensView) => {
    if (next.open !== state.open || next.focus !== state.focus) {
      state = next;
      for (const listener of [...listeners]) {
        listener();
      }
    }
  };
  return {
    getTokens: () => state,
    toggle: () => set({ open: !state.open, focus: null }),
    setFocus: (focus) => set({ ...state, focus: state.open ? focus : null }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// req: token.panel-focus
export function useIsFocused(tokens: TokensStore, id: EntityId): boolean {
  const select = useCallback(() => tokens.getTokens().focus === id, [tokens, id]);
  return useSyncExternalStore(tokens.subscribe, select);
}

// req: token.panel
export function useTokensOpen(tokens: TokensStore): boolean {
  const select = useCallback(() => tokens.getTokens().open, [tokens]);
  return useSyncExternalStore(tokens.subscribe, select);
}
