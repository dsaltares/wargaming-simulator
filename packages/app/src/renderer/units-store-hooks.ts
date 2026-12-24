import { useStore } from "zustand/react";
import type { Units, UnitsChoice } from "#/logic/units.ts";
import type { UnitsStore } from "./units-store.ts";

// req: measure.units, pack.units
export function useUnits(units: UnitsStore): Units {
  return useStore(units, (view) => view.units);
}

// req: measure.units, pack.units
/** The player's stored choice, which the "Units" submenu marks and coherency is typed in. */
export function useUnitsChoice(units: UnitsStore): UnitsChoice {
  return useStore(units, ({ choice }) => choice);
}
