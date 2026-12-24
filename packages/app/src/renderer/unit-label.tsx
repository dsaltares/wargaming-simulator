import type { GameStore } from "@wargaming/core/game-store.ts";
import type { RefObject } from "react";
import type { Camera } from "three";
import { hoverLabel } from "#/logic/unit-label.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { HoverStore } from "./hover-store.ts";
import { placeOver } from "./screen-label.ts";

export type UnitLabelProps = { labelRef: RefObject<HTMLDivElement | null> };

// req: unit.label
/** The hovered stand's unit and player names, tokens and wounds, over the canvas. The unit label edge fills, places and shows it. */
export function UnitLabel({ labelRef }: UnitLabelProps) {
  return (
    <div
      ref={labelRef}
      data-testid="unit-label"
      hidden
      className="pointer-events-none absolute top-0 left-0 whitespace-nowrap rounded bg-background/85 px-1.5 py-0.5 font-medium text-foreground text-sm shadow-sm"
    />
  );
}

export type UnitLabelEdgeOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  hover: HoverStore;
  store: GameStore;
  /** True while terrain mode is on: no stand shows its label then. */
  hidden: () => boolean;
  label: () => HTMLElement | null;
};

// req: unit.label, terrain-mode.exclusive
/** Each frame, puts the label over the hovered stand's unit centre, or hides it. */
export function attachUnitLabel(options: UnitLabelEdgeOptions): FrameEdge {
  const { canvas, camera, hover, store, hidden, label } = options;
  return {
    update() {
      const element = label();
      if (element === null) {
        return;
      }
      const shown = hidden() ? null : hoverLabel(store.getState(), hover.getState().standId);
      element.hidden = shown === null;
      if (shown === null) {
        return;
      }
      element.textContent = shown.text;
      placeOver(element, shown.at, canvas, camera);
    },
  };
}
