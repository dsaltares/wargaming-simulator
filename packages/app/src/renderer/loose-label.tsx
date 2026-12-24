import type { GameStore } from "@wargaming/core/game-store.ts";
import type { RefObject } from "react";
import type { Camera } from "three";
import { looseLabel } from "#/logic/loose-label.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { HoverStore } from "./hover-store.ts";
import { placeOver } from "./screen-label.ts";

export type LooseLabelProps = { labelRef: RefObject<HTMLDivElement | null> };

// req: loose.label
/** The hovered loose token's name, over the canvas. The loose label edge fills, places and shows it. */
export function LooseLabel({ labelRef }: LooseLabelProps) {
  return (
    <div
      ref={labelRef}
      data-testid="loose-label"
      hidden
      className="pointer-events-none absolute top-0 left-0 whitespace-nowrap rounded bg-background/85 px-1.5 py-0.5 font-medium text-foreground text-sm shadow-sm"
    />
  );
}

export type LooseLabelEdgeOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  hover: HoverStore;
  store: GameStore;
  /** True while terrain mode is on: no token shows its label then. */
  hidden: () => boolean;
  label: () => HTMLElement | null;
};

// req: loose.label, terrain-mode.exclusive
/** Each frame, puts the label over the hovered loose token, or hides it. */
export function attachLooseLabel(options: LooseLabelEdgeOptions): FrameEdge {
  const { canvas, camera, hover, store, hidden, label } = options;
  return {
    update() {
      const element = label();
      if (element === null) {
        return;
      }
      const shown = hidden() ? null : looseLabel(store.getState(), hover.getState().looseId);
      element.hidden = shown === null;
      if (shown === null) {
        return;
      }
      element.textContent = shown.text;
      placeOver(element, shown.at, canvas, camera);
    },
  };
}
