import { useCallback, useSyncExternalStore } from "react";
import type { TerrainStore } from "./terrain-store.ts";

// req: terrain-mode.toggle
/** Whether terrain mode is on. */
export function useTerrainMode(terrain: TerrainStore): boolean {
  const select = useCallback(() => terrain.getTerrain().mode, [terrain]);
  return useSyncExternalStore(terrain.subscribe, select);
}
