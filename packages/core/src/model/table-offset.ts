import type { Table } from "./game-state.ts";
import type { Point } from "./geometry.ts";

export type OffsetRange = { minX: number; maxX: number; minY: number; maxY: number };

// req: terrain.move
// req: loose.move
/** The whole-millimetre offsets, per axis, that keep every point on the table. */
export function tableMoveRange(table: Table, points: readonly Point[]): OffsetRange {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    minX: Math.ceil(-table.width / 2 - Math.min(...xs)),
    maxX: Math.floor(table.width / 2 - Math.max(...xs)),
    minY: Math.ceil(-table.depth / 2 - Math.min(...ys)),
    maxY: Math.floor(table.depth / 2 - Math.max(...ys)),
  };
}

// req: terrain.move
// req: loose.move
/** `by` with each axis cut into the points' move range. */
export function clampTableOffset(table: Table, points: readonly Point[], by: Point): Point {
  const range = tableMoveRange(table, points);
  return {
    x: Math.min(Math.max(by.x, range.minX), range.maxX),
    y: Math.min(Math.max(by.y, range.minY), range.maxY),
  };
}
