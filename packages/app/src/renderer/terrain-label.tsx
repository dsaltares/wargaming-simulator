import type { GameStore } from "@wargaming/core/game-store.ts";
import type { RefObject } from "react";
import type { Camera } from "three";
import { terrainLabel } from "#/logic/terrain-label.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { HoverStore } from "./hover-store.ts";
import { placeOver } from "./screen-label.ts";
import type { TerrainStore } from "./terrain-store.ts";

export type TerrainLabelProps = { labelRef: RefObject<HTMLDivElement | null> };

// req: terrain-label.hover
/** The hovered piece's name and category, over the canvas. The terrain label edge fills it. */
export function TerrainLabel({ labelRef }: TerrainLabelProps) {
  return (
    <div
      ref={labelRef}
      data-testid="terrain-label"
      hidden
      className="pointer-events-none absolute top-0 left-0 whitespace-nowrap rounded bg-background/85 px-1.5 py-0.5 font-medium text-foreground text-sm shadow-sm"
    />
  );
}

export type TerrainLabelEdgeOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  hover: HoverStore;
  store: GameStore;
  terrain: TerrainStore;
  label: () => HTMLElement | null;
};

// req: terrain-label.hover, terrain-mode.exclusive
/** Whether the label may show: in terrain mode, with no path drawing in progress. */
function labelled(terrain: TerrainStore): boolean {
  const { mode, drawing } = terrain.getTerrain();
  return mode && drawing === null;
}

// req: terrain-label.hover, terrain-mode.exclusive
/** Each frame, puts the label over the hovered piece's position, or hides it. */
export function attachTerrainLabel(options: TerrainLabelEdgeOptions): FrameEdge {
  const { canvas, camera, hover, store, terrain, label } = options;
  return {
    update() {
      const element = label();
      if (element === null) {
        return;
      }
      const shown = labelled(terrain)
        ? terrainLabel(store.getState(), hover.getHoveredPiece())
        : null;
      element.hidden = shown === null;
      if (shown === null) {
        return;
      }
      element.textContent = shown.text;
      placeOver(element, shown.at, canvas, camera);
    },
  };
}
