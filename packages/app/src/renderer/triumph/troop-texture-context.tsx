import { createContext, type ReactNode, useContext, useSyncExternalStore } from "react";
import type { TextureState } from "#/renderer/texture-cache.ts";
import type { StandArt, TroopTextures } from "./troop-textures.ts";

const TroopTexturesContext = createContext<TroopTextures | null>(null);

export function TroopTexturesProvider({
  troopTextures,
  children,
}: {
  troopTextures: TroopTextures;
  children: ReactNode;
}) {
  return <TroopTexturesContext value={troopTextures}>{children}</TroopTexturesContext>;
}

// req: troop.art, troop.art-fallback, camp.art
/** The troop's or camp's art from the page's cache; re-renders when it becomes ready or fails. */
export function useStandArtTexture(art: StandArt): TextureState {
  const troopTextures = useContext(TroopTexturesContext);
  if (troopTextures === null) {
    throw new Error("useStandArtTexture needs a TroopTexturesProvider");
  }
  return useSyncExternalStore(troopTextures.subscribe, () => troopTextures.get(art));
}
