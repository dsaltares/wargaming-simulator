import type { PlanePoint } from "@wargaming/core/model/geometry.ts";

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export function boundsOf(points: readonly PlanePoint[]): Bounds {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}
