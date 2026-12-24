import { useStore } from "zustand/react";
import { createViewStore, type ReadableStore } from "#/renderer/view-store.ts";

/** Whether the "Set up battle" wizard is open: the "Table" menu and "New game" open it. */
export type BattleWizardStore = ReadableStore<{ open: boolean }> & {
  setOpen(open: boolean): void;
};

// req: tgen.open, pack.new-dialog-setup
export function createBattleWizardStore(): BattleWizardStore {
  const { read, set } = createViewStore({ open: false });
  return { ...read, setOpen: (open) => set({ open }) };
}

// req: tgen.open
export function useBattleWizardOpen(wizard: BattleWizardStore): boolean {
  return useStore(wizard, (state) => state.open);
}
