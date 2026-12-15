import type { GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";

/** Read-only access for the production e2e test, installed in every build (design §4). */
export type TestBridge = {
  getState(): GameState;
  /** How many commands the game store has applied since the page loaded. */
  commandCount(): number;
};

declare global {
  interface Window {
    __wargaming?: TestBridge;
  }
}

/** Installs `window.__wargaming` for the store; returns the function that removes it. */
export function installTestBridge(store: GameStore): () => void {
  let count = 0;
  const unsubscribe = store.subscribe(() => {
    count += 1;
  });
  const bridge: TestBridge = { getState: store.getState, commandCount: () => count };
  window.__wargaming = bridge;
  return () => {
    unsubscribe();
    if (window.__wargaming === bridge) {
      delete window.__wargaming;
    }
  };
}
