import { createContext, type ReactNode, useContext, useSyncExternalStore } from "react";
import type { ModelCache, ModelState } from "./model-cache.ts";

const TerrainModelsContext = createContext<ModelCache | null>(null);

export function TerrainModelsProvider({
  terrainModels,
  children,
}: {
  terrainModels: ModelCache;
  children: ReactNode;
}) {
  return <TerrainModelsContext value={terrainModels}>{children}</TerrainModelsContext>;
}

// req: terrain.models
/** The model's state from the page's cache; re-renders when it becomes ready or fails. */
export function useTerrainModel(key: string): ModelState {
  const terrainModels = useContext(TerrainModelsContext);
  if (terrainModels === null) {
    throw new Error("useTerrainModel needs a TerrainModelsProvider");
  }
  return useSyncExternalStore(terrainModels.subscribe, () => terrainModels.get(key));
}
