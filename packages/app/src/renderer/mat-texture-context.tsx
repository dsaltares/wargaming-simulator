import type { Mat } from "@wargaming/core/model/mat.ts";
import { createContext, type ReactNode, useContext, useSyncExternalStore } from "react";
import type { MatTextures } from "./mat-textures.ts";
import type { TextureState } from "./texture-cache.ts";

const MatTexturesContext = createContext<MatTextures | null>(null);

export function MatTexturesProvider({
  matTextures,
  children,
}: {
  matTextures: MatTextures;
  children: ReactNode;
}) {
  return <MatTexturesContext value={matTextures}>{children}</MatTexturesContext>;
}

// req: mat.render, mat.fallback
/** The mat's texture state from the page's cache; re-renders when it becomes ready or fails. */
export function useMatTexture(mat: Mat): TextureState {
  const matTextures = useContext(MatTexturesContext);
  if (matTextures === null) {
    throw new Error("useMatTexture needs a MatTexturesProvider");
  }
  return useSyncExternalStore(matTextures.subscribe, () => matTextures.get(mat));
}

/** The page's mat texture cache; none in a view mounted without one, as in some tests. */
export function useMatTextures(): MatTextures | null {
  return useContext(MatTexturesContext);
}
