import type { GameStore } from "@wargaming/core/game-store.ts";
import { loadUnits, saveUnits, type Units, type UnitsChoice } from "#/logic/units.ts";
import { packOf } from "./pack-hooks.ts";
import { createViewStore, type ReadableStore } from "./view-store.ts";

export type UnitsView = {
  /** The units distances are shown in: MU when the game's pack fixes them, else the choice. */
  units: Units;
  /** The player's stored choice, whatever the game's pack. */
  choice: UnitsChoice;
};

/** The units distances are shown in: distance labels subscribe so they relabel when it changes. */
export type UnitsStore = ReadableStore<UnitsView> & {
  /** Applies and saves the choice. */
  setUnits(units: UnitsChoice): void;
};

type UnitsStorage = () => Pick<Storage, "getItem" | "setItem">;

const getLocalStorage: UnitsStorage = () => localStorage;

// req: measure.units, measure.units-storage, pack.units, pack.follow
/** Follows `store` for as long as both live: the app makes one for its game store. */
export function createUnitsStore(
  store: GameStore,
  getStorage: UnitsStorage = getLocalStorage,
): UnitsStore {
  const viewOf = (choice: UnitsChoice): UnitsView => ({
    units: packOf(store).units === "choice" ? choice : "mu",
    choice,
  });
  const { read, set } = createViewStore(viewOf(loadUnits(getStorage)));
  store.subscribe(() => set(viewOf(read.getState().choice)));
  return {
    ...read,
    setUnits(choice) {
      saveUnits(getStorage, choice);
      set(viewOf(choice));
    },
  };
}
