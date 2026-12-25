import { createStore } from "zustand/vanilla";
import type { GetStorage } from "#/logic/browser-storage.ts";
import { loadSnap, saveSnap } from "#/logic/snap-choice.ts";
import { getLocalStorage } from "./local-storage.ts";
import type { ReadableStore } from "./view-store.ts";

/** Whether snapping is on: drags read it at each move, the "Snap" toggle shows and sets it. */
export type SnapStore = ReadableStore<boolean> & {
  /** Applies and saves the choice. */
  setSnap(snap: boolean): void;
};

// req: snap.toggle, snap.storage
export function createSnapStore(getStorage: GetStorage = getLocalStorage): SnapStore {
  const { setState, ...read } = createStore(() => loadSnap(getStorage));
  return {
    ...read,
    setSnap(next) {
      saveSnap(getStorage, next);
      setState(next);
    },
  };
}
