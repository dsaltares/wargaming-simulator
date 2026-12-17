import { switchTerrainMode, type TerrainModeStores } from "#/logic/terrain-mode.ts";
import { keyBelongsElsewhere } from "./key-owners.ts";
import { selectPieces } from "./terrain-store.ts";

export type TerrainKeysOptions = TerrainModeStores & {
  /** Whether a drag or turn is in progress: keys then belong to it. */
  busy: () => boolean;
};

// req: terrain-mode.toggle, terrain-select.click
/**
 * T, by physical position, toggles terrain mode, and Escape clears the terrain selection; returns
 * the function that removes the listener.
 */
export function attachTerrainKeys(options: TerrainKeysOptions): () => void {
  const { terrain, busy } = options;
  const onKeyDown = (event: KeyboardEvent) => {
    // A path drawing in progress keeps terrain mode on, as a drag or turn does.
    if (
      keyBelongsElsewhere(event) ||
      event.repeat ||
      busy() ||
      terrain.getTerrain().drawing !== null
    ) {
      return;
    }
    if (event.code === "KeyT" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      switchTerrainMode(options, !terrain.getTerrain().mode);
    } else if (event.key === "Escape" && terrain.getTerrain().mode) {
      selectPieces(terrain, { type: "cleared" });
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
