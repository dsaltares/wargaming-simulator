import type { Point } from "@wargaming/core/model/geometry.ts";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial } from "three";
import { SELECTION_COLOUR } from "./colours.ts";
import { OVERLAY_RENDER_ORDER } from "./overlay.ts";
import type { TerrainStore } from "./terrain-store.ts";
import { toThree } from "./three-mapping.ts";

// req: path-draw.points
export const PATH_DRAW_NAME = "path-draw";
export const PATH_DRAW_POINTER_NAME = "path-draw-pointer";
/** How far above the table the drawn path lies, in mm. */
export const PATH_DRAW_LIFT = 0.5;
const NO_POINTS: readonly Point[] = [];
/** The drawing never takes pointer hits. */
const NO_RAYCAST = () => undefined;

/** A line over the table and any terrain: it skips the depth test and is drawn last. */
function overlayLine(name: string, points: readonly Point[]): Line {
  const positions = points.flatMap((point) => toThree(point, PATH_DRAW_LIFT));
  const geometry = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute(positions, 3),
  );
  const material = new LineBasicMaterial({
    color: SELECTION_COLOUR,
    depthTest: false,
    depthWrite: false,
  });
  const line = new Line(geometry, material);
  line.name = name;
  line.renderOrder = OVERLAY_RENDER_ORDER;
  line.raycast = NO_RAYCAST;
  return line;
}

function dispose(line: Line): void {
  line.geometry.dispose();
  (line.material as LineBasicMaterial).dispose();
}

function useDrawnPoints(terrain: TerrainStore): readonly Point[] {
  return useSyncExternalStore(
    terrain.subscribe,
    () => terrain.getTerrain().drawing?.points ?? NO_POINTS,
  );
}

// req: path-draw.points
/**
 * The path being drawn, through its points so far, and the `path-draw-pointer` line from its last
 * point to the pointer, which the terrain input edge places each frame.
 */
export function PathDrawMesh({ terrain }: { terrain: TerrainStore }) {
  const points = useDrawnPoints(terrain);
  const path = useMemo(() => overlayLine(PATH_DRAW_NAME, points), [points]);
  useEffect(() => () => dispose(path), [path]);
  const pointer = useMemo(() => {
    const line = overlayLine(PATH_DRAW_POINTER_NAME, [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
    line.visible = false;
    return line;
  }, []);
  useEffect(() => () => dispose(pointer), [pointer]);
  return (
    <>
      {points.length > 1 ? <primitive object={path} /> : null}
      <primitive object={pointer} />
    </>
  );
}
