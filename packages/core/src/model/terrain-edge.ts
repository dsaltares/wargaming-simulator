import type { Table } from "./game-state.ts";
import type { Point } from "./geometry.ts";

export const TABLE_EDGES = ["near", "left", "far", "right"] as const;
export type TableEdge = (typeof TABLE_EDGES)[number];

// req: terrain.edge-place
export const EDGE_FACINGS = {
  near: 0,
  left: 900,
  far: 1800,
  right: 2700,
} as const satisfies Record<TableEdge, number>;

export type EdgePose = { position: Point; facing: number };

// req: terrain.edge-place
/** Where a piece with a flat side lies on `edge`, its centre at `along` along that edge. */
export function edgePose(
  table: Table,
  edge: TableEdge,
  size: { depth: number },
  along: number,
): EdgePose {
  const facing = EDGE_FACINGS[edge];
  switch (edge) {
    case "near":
      return { position: { x: along, y: 0 - inset(table.depth, size.depth) }, facing };
    case "far":
      return { position: { x: along, y: inset(table.depth, size.depth) }, facing };
    case "left":
      return { position: { x: 0 - inset(table.width, size.depth), y: along }, facing };
    case "right":
      return { position: { x: inset(table.width, size.depth), y: along }, facing };
  }
}

/**
 * The centre's distance from the table's middle line, rounded up so the flat side reaches the edge.
 * `+ 0` turns -0 into 0, and the callers negate it as `0 - …` for the same reason.
 */
function inset(tableLength: number, depth: number): number {
  return Math.ceil(tableLength / 2 - depth / 2) + 0;
}
