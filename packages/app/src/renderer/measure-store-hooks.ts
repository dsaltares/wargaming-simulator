import { useCallback, useSyncExternalStore } from "react";
import type { Tool } from "../logic/measure.ts";
import type { MeasureStore } from "./measure-store.ts";

// req: measure.mode
/** The current tool, or null with measure mode off. */
export function useMeasureTool(measure: MeasureStore): Tool | null {
  const select = useCallback(() => measure.getMeasure().tool, [measure]);
  return useSyncExternalStore(measure.subscribe, select);
}
