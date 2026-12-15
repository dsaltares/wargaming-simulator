import { useSyncExternalStore } from "react";
import type { Units } from "../logic/units.ts";
import type { UnitsStore } from "./units-store.ts";

// req: measure.units
export function useUnits(units: UnitsStore): Units {
  return useSyncExternalStore(units.subscribe, units.getUnits);
}
