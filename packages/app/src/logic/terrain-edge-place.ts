import type { Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import { type EdgePose, edgePose, type TableEdge } from "@wargaming/core/model/terrain-edge.ts";

// req: gallery.place-edge
const TIE_ORDER: readonly [TableEdge, ...TableEdge[]] = ["near", "left", "far", "right"];

// req: gallery.place-edge
/** The table edge nearest the point, measured to the edge as a segment; ties go near, left, far, right. */
export function nearestEdge(table: Table, point: PlanePoint): TableEdge {
  const [first, ...rest] = TIE_ORDER;
  return rest.reduce(
    (best, edge) =>
      distanceToEdge(table, edge, point) < distanceToEdge(table, best, point) ? edge : best,
    first,
  );
}

function distanceToEdge(table: Table, edge: TableEdge, { x, y }: PlanePoint): number {
  const halfWidth = table.width / 2;
  const halfDepth = table.depth / 2;
  switch (edge) {
    case "near":
      return Math.hypot(beyond(x, halfWidth), y + halfDepth);
    case "far":
      return Math.hypot(beyond(x, halfWidth), y - halfDepth);
    case "left":
      return Math.hypot(beyond(y, halfDepth), x + halfWidth);
    case "right":
      return Math.hypot(beyond(y, halfDepth), x - halfWidth);
  }
}

function beyond(value: number, half: number): number {
  return Math.max(Math.abs(value) - half, 0);
}

// req: gallery.coast
/** The length of the table edge, in mm. */
export function edgeLength(table: Table, edge: TableEdge): number {
  return edge === "near" || edge === "far" ? table.width : table.depth;
}

function alongEdge(edge: TableEdge, { x, y }: PlanePoint): number {
  return edge === "near" || edge === "far" ? x : y;
}

// req: gallery.place-edge
/**
 * A half oval on the edge nearest the focus: its centre at the focus along it, moved as little as
 * needed for its flat side to be on the table, or at the edge's middle when the side is longer.
 */
export function halfOvalPose(
  table: Table,
  focus: PlanePoint,
  size: { width: number; depth: number },
): EdgePose {
  const edge = nearestEdge(table, focus);
  const room = Math.floor((edgeLength(table, edge) - size.width) / 2);
  const along = room < 0 ? 0 : clamp(Math.round(alongEdge(edge, focus)), room);
  return edgePose(table, edge, size, along);
}

// `+ 0` turns -0 into 0.
function clamp(value: number, half: number): number {
  return Math.min(Math.max(value, -half), half) + 0;
}

// req: gallery.coast
/** A coast of the depth as long as the edge, lying on it. */
export function coastPlacement(
  table: Table,
  edge: TableEdge,
  depth: number,
): EdgePose & { size: AreaSize } {
  const size: AreaSize = {
    type: "area",
    outline: "shore",
    width: edgeLength(table, edge),
    depth,
  };
  return { ...edgePose(table, edge, size, 0), size };
}
