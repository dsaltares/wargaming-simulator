import { useSyncExternalStore } from "react";
import type { TerrainStore } from "./terrain-store.ts";

export const DRAW_HINT = "Click to add points. Double-click or press Enter to finish. Esc cancels.";

// req: path-draw.points
/** While a path is drawn, the hint on how to draw it, over the top of the canvas. */
export function DrawHint({ terrain }: { terrain: TerrainStore }) {
  const drawing = useSyncExternalStore(
    terrain.subscribe,
    () => terrain.getTerrain().drawing !== null,
  );
  return drawing ? (
    <div
      data-testid="draw-hint"
      className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-background/85 px-2 py-1 text-foreground text-sm shadow-sm"
    >
      {DRAW_HINT}
    </div>
  ) : null;
}
