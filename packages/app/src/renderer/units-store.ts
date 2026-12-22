import type { GameStore } from "@wargaming/core/game-store.ts";
import { loadUnits, saveUnits, type Units, type UnitsChoice } from "#/logic/units.ts";
import { packOf } from "./pack-hooks.ts";

/** The units distances are shown in: distance labels subscribe so they relabel when it changes. */
export type UnitsStore = {
  /** MU when the game's pack fixes its units, else the player's choice. */
  getUnits(): Units;
  /** The player's stored choice, whatever the game's pack. */
  getChoice(): UnitsChoice;
  /** Applies and saves the choice. */
  setUnits(units: UnitsChoice): void;
  /** Called when the units or the choice change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

type UnitsStorage = () => Pick<Storage, "getItem" | "setItem">;

const getLocalStorage: UnitsStorage = () => localStorage;

// req: measure.units, measure.units-storage, pack.units, pack.follow
export function createUnitsStore(
  store: GameStore,
  getStorage: UnitsStorage = getLocalStorage,
): UnitsStore {
  let choice = loadUnits(getStorage);
  const listeners = new Set<() => void>();
  const getUnits = (): Units => (packOf(store).units === "choice" ? choice : "mu");
  const notify = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  let shown = getUnits();
  const followGame = () => {
    const next = getUnits();
    if (next !== shown) {
      shown = next;
      notify();
    }
  };
  let unsubscribeGame: (() => void) | null = null;
  return {
    getUnits,
    getChoice: () => choice,
    setUnits(next) {
      saveUnits(getStorage, next);
      if (next !== choice) {
        choice = next;
        shown = getUnits();
        notify();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      if (unsubscribeGame === null) {
        shown = getUnits();
        unsubscribeGame = store.subscribe(followGame);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && unsubscribeGame !== null) {
          unsubscribeGame();
          unsubscribeGame = null;
        }
      };
    },
  };
}
