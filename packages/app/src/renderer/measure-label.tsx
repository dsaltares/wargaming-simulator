import type { GameStore } from "@wargaming/core/game-store.ts";
import { type RefObject, useMemo } from "react";
import { type Camera, Vector3 } from "three";
import { shownLabel } from "../logic/measure.ts";
import { formatDistance } from "../logic/units.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import type { MeasureStore } from "./measure-store.ts";
import { useMeasureLabel } from "./measure-store-hooks.ts";
import { toThree } from "./three-mapping.ts";
import type { UnitsStore } from "./units-store.ts";
import { useUnits } from "./units-store-hooks.ts";

export type MeasureLabelProps = {
  measure: MeasureStore;
  store: GameStore;
  units: UnitsStore;
  labelRef: RefObject<HTMLDivElement | null>;
};

// req: measure.ruler, measure.range, measure.units
/**
 * The shown distance in the chosen units, over the canvas (design §4). The label frame edge
 * places and shows it.
 */
export function MeasureLabel({ measure, store, units, labelRef }: MeasureLabelProps) {
  const spot = useMeasureLabel(measure, store);
  const chosen = useUnits(units);
  const text = useMemo(
    () => (spot === null ? "" : formatDistance(spot.distance, chosen)),
    [spot, chosen],
  );
  return (
    <div
      ref={labelRef}
      data-testid="measure-label"
      hidden
      className="pointer-events-none absolute top-0 left-0 rounded bg-background/85 px-1.5 py-0.5 font-medium text-foreground text-sm shadow-sm"
    >
      {text}
    </div>
  );
}

export type MeasureLabelEdgeOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  measure: MeasureStore;
  store: GameStore;
  label: () => HTMLElement | null;
};

// req: measure.ruler, measure.range
/**
 * Each frame, puts the label over the ruler's midpoint or the range's pointer end, or hides it
 * with nothing shown.
 */
export function attachMeasureLabel(options: MeasureLabelEdgeOptions): FrameEdge {
  const { canvas, camera, measure, store, label } = options;
  const projected = new Vector3();
  return {
    update() {
      const element = label();
      if (element === null) {
        return;
      }
      const spot = shownLabel(measure.getMeasure(), store.getState());
      element.hidden = spot === null;
      if (spot === null) {
        return;
      }
      camera.updateMatrixWorld();
      projected.set(...toThree(spot.at)).project(camera);
      const { width, height } = canvas.getBoundingClientRect();
      const x = ((projected.x + 1) / 2) * width;
      const y = ((1 - projected.y) / 2) * height;
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    },
  };
}
