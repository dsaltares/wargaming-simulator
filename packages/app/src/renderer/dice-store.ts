import { useStore } from "zustand/react";
import {
  type ControlsAction,
  type DiceControls,
  INITIAL_CONTROLS,
  reduceControls,
} from "#/logic/dice-controls.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

/** The dice panel's view state: page-lived, never persisted, never in the game (design §5). */
export type DiceView = { open: boolean; controls: DiceControls };

export type DiceStore = ReadableStore<DiceView> & {
  toggle(): void;
  dispatch(action: ControlsAction): void;
};

// req: dice.panel, dice.controls
export function createDiceStore(): DiceStore {
  const { read, set } = createViewStore<DiceView>({ open: false, controls: INITIAL_CONTROLS });
  return {
    ...read,
    toggle: () => set({ open: !read.getState().open }),
    dispatch: (action) => set({ controls: reduceControls(read.getState().controls, action) }),
  };
}

// req: dice.panel
export function useDiceOpen(dice: DiceStore): boolean {
  return useStore(dice, ({ open }) => open);
}

// req: dice.controls
export function useDiceControls(dice: DiceStore): DiceControls {
  return useStore(dice, ({ controls }) => controls);
}
