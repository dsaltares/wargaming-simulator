import { loadSnap, saveSnap } from "#/logic/snap-choice.ts";

/** Whether snapping is on: drags read it at each move, the "Snap" toggle shows and sets it. */
export type SnapStore = {
  getSnap(): boolean;
  /** Applies and saves the choice. */
  setSnap(snap: boolean): void;
  /** Called when the choice changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

type SnapStorage = () => Pick<Storage, "getItem" | "setItem">;

const getLocalStorage: SnapStorage = () => localStorage;

// req: snap.toggle, snap.storage
export function createSnapStore(getStorage: SnapStorage = getLocalStorage): SnapStore {
  let snap = loadSnap(getStorage);
  const listeners = new Set<() => void>();
  return {
    getSnap: () => snap,
    setSnap(next) {
      saveSnap(getStorage, next);
      if (next !== snap) {
        snap = next;
        for (const listener of [...listeners]) {
          listener();
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
