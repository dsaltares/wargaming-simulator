import type { GameStore } from "@wargaming/core/game-store.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { createUnitsStore, type UnitsStore } from "#/renderer/units-store.ts";

/** A units store following `store`, whose storage holds `units` and keeps what is saved. */
export function storedUnits(store: GameStore, units: UnitsChoice = "in"): UnitsStore {
  let saved: string | null = `"${units}"`;
  return createUnitsStore(store, () => ({
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  }));
}
