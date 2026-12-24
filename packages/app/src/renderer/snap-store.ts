import { createStore } from "zustand/vanilla";
import { loadSnap, saveSnap } from "#/logic/snap-choice.ts";
import type { ReadableStore } from "./view-store.ts";

/** Whether snapping is on: drags read it at each move, the "Snap" toggle shows and sets it. */
export type SnapStore = ReadableStore<boolean> & {
  /** Applies and saves the choice. */
  setSnap(snap: boolean): void;
};

type SnapStorage = () => Pick<Storage, "getItem" | "setItem">;

const getLocalStorage: SnapStorage = () => localStorage;

// req: snap.toggle, snap.storage
export function createSnapStore(getStorage: SnapStorage = getLocalStorage): SnapStore {
  const { setState, ...read } = createStore(() => loadSnap(getStorage));
  return {
    ...read,
    setSnap(next) {
      saveSnap(getStorage, next);
      setState(next);
    },
  };
}
