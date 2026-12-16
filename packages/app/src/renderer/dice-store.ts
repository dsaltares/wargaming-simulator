import { useCallback, useSyncExternalStore } from "react";
import {
  type ControlsAction,
  type DiceControls,
  INITIAL_CONTROLS,
  reduceControls,
} from "#/logic/dice-controls.ts";

/** The dice panel's view state: page-lived, never persisted, never in the game (design §5). */
export type DiceView = { open: boolean; controls: DiceControls };

export type DiceStore = {
  getDice(): DiceView;
  toggle(): void;
  dispatch(action: ControlsAction): void;
  /** Called when the view state changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

// req: dice.panel, dice.controls
export function createDiceStore(): DiceStore {
  let state: DiceView = { open: false, controls: INITIAL_CONTROLS };
  const listeners = new Set<() => void>();
  const set = (next: DiceView) => {
    if (next !== state) {
      state = next;
      for (const listener of [...listeners]) {
        listener();
      }
    }
  };
  return {
    getDice: () => state,
    toggle: () => set({ ...state, open: !state.open }),
    dispatch(action) {
      const controls = reduceControls(state.controls, action);
      if (controls !== state.controls) {
        set({ ...state, controls });
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// req: dice.panel
export function useDiceOpen(dice: DiceStore): boolean {
  const select = useCallback(() => dice.getDice().open, [dice]);
  return useSyncExternalStore(dice.subscribe, select);
}

// req: dice.controls
export function useDiceControls(dice: DiceStore): DiceControls {
  const select = useCallback(() => dice.getDice().controls, [dice]);
  return useSyncExternalStore(dice.subscribe, select);
}
