import { useThree } from "@react-three/fiber";
import { useMemo } from "react";
import type { FrameEdge } from "./frame-loop.tsx";
import { attachLooseLabel } from "./loose-label.tsx";
import { attachMeasureLabel } from "./measure-label.tsx";
import { attachMoveLabel, attachWheelLabel } from "./move-label.tsx";
import type { SceneProps } from "./scene-props.ts";
import { attachTerrainLabel } from "./terrain-label.tsx";
import { attachUnitLabel } from "./unit-label.tsx";

// req: measure.ruler, unit.label, drag.distance, terrain-mode.exclusive, terrain-label.hover
// req: wheel.feedback, loose.label
/** The DOM labels over the canvas: they run after the input edges, at this frame's pose. */
export function useLabelEdges({
  store,
  measure,
  terrain,
  drag,
  hover,
  elements,
}: SceneProps): readonly FrameEdge[] {
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  return useMemo(
    () => [
      attachMeasureLabel({ canvas, camera, measure, store, label: () => elements.measure.current }),
      attachUnitLabel({
        canvas,
        camera,
        hover,
        store,
        hidden: () => terrain.getState().mode,
        label: () => elements.unit.current,
      }),
      attachLooseLabel({
        canvas,
        camera,
        hover,
        store,
        hidden: () => terrain.getState().mode,
        label: () => elements.loose.current,
      }),
      attachTerrainLabel({
        canvas,
        camera,
        hover,
        store,
        terrain,
        label: () => elements.terrain.current,
      }),
      attachMoveLabel({ canvas, camera, drag, store, label: () => elements.move.current }),
      attachWheelLabel({ canvas, camera, drag, label: () => elements.wheel.current }),
    ],
    [canvas, camera, store, measure, terrain, drag, hover, elements],
  );
}
