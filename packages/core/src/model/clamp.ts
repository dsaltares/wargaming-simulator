import type { Stand, Table } from "./game-state.ts";
import type { Point } from "./geometry.ts";

// req: state.integers
/** Rounds a computed length to whole millimetres with Math.round (halves toward +∞), never -0. */
export function roundMm(value: number): number {
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

// req: state.move-stand
/**
 * The position nearest to `point`, per axis, at which the stand's whole base lies on the table.
 * The one clamping function: the stand.move command and the drag preview both use it.
 */
export function clampStandPosition(table: Table, stand: Stand, point: Point): Point {
  const half = baseHalfExtents(stand);
  return {
    x: clampAxis(point.x, table.width / 2 - half.x),
    y: clampAxis(point.y, table.depth / 2 - half.y),
  };
}

/** Half the base's unturned footprint along x and y. Facing is not yet changed by any command. */
function baseHalfExtents(stand: Stand): { x: number; y: number } {
  switch (stand.base.shape) {
    case "rect":
    case "oval":
      return { x: stand.base.width / 2, y: stand.base.depth / 2 };
    case "round":
      return { x: stand.base.diameter / 2, y: stand.base.diameter / 2 };
  }
}

/** Clamps `value` to [-limit, limit], with both limits and the result rounded once. */
function clampAxis(value: number, limit: number): number {
  const min = roundMm(-limit);
  const max = roundMm(limit);
  return roundMm(Math.min(Math.max(value, min), max));
}
