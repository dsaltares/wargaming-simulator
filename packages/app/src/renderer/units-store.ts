import { loadUnits, saveUnits, type Units } from "../logic/units.ts";

/** The chosen units: distance labels subscribe so they relabel when it changes. */
export type UnitsStore = {
  getUnits(): Units;
  /** Applies and saves the choice. */
  setUnits(units: Units): void;
  /** Called when the units change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

type UnitsStorage = () => Pick<Storage, "getItem" | "setItem">;

const getLocalStorage: UnitsStorage = () => localStorage;

// req: measure.units, measure.units-storage
export function createUnitsStore(getStorage: UnitsStorage = getLocalStorage): UnitsStore {
  let units = loadUnits(getStorage);
  const listeners = new Set<() => void>();
  return {
    getUnits: () => units,
    setUnits(next) {
      saveUnits(getStorage, next);
      if (next !== units) {
        units = next;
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
