import type { CampKindId } from "@wargaming/core/triumph/camp.ts";
import { useStore } from "zustand/react";
import { createViewStore, type ReadableStore } from "#/renderer/view-store.ts";

/** What Troop type starts at: a kind of camp, or `unit`, the pack's first type as in the "Add" menu. */
export type AddUnitStart = "unit" | CampKindId;

/**
 * How "Add unit" starts, null while it is closed, and the button the focus goes back to when it
 * closes, kept after it closes.
 */
export type AddUnitOpening = { start: AddUnitStart | null; opener: HTMLElement | null };

/** Whether "Add unit" is open: the "Add" menu and the "Deployment" card open it. */
export type AddUnitStore = ReadableStore<AddUnitOpening> & {
  open(start: AddUnitStart, opener?: HTMLElement): void;
  close(): void;
};

// req: unit.add-dialog, battle.add
export function createAddUnitStore(): AddUnitStore {
  const { read, set } = createViewStore<AddUnitOpening>({ start: null, opener: null });
  return {
    ...read,
    open: (start, opener) => set({ start, opener: opener ?? null }),
    close: () => set({ start: null }),
  };
}

// req: unit.add-dialog, battle.add
export function useAddUnitOpening(addUnit: AddUnitStore): AddUnitOpening {
  return useStore(addUnit, (state) => state);
}
