import type { Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";

/** A path being drawn: its kind, its width in mm and its centre line's points so far. */
export type PathDraw = { kind: TerrainKind; width: number; points: readonly Point[] };

/** A finished path's position and its points relative to it, at facing 0. */
export type FinishedPath = { position: Point; points: Point[] };

export const MIN_POINT_GAP = 5;
export const MAX_PATH_POINTS = 100;
const MIN_FINISHED_POINTS = 2;

// req: gallery.path
export function startPathDraw(kind: TerrainKind, width: number): PathDraw {
  return { kind, width, points: [] };
}

// req: gallery.place, path-draw.points
/** The point rounded to whole mm per axis, moved onto the table if off it. */
export function roundedOntoTable(point: PlanePoint, table: Table): Point {
  return {
    x: clamp(Math.round(point.x), Math.floor(table.width / 2)),
    y: clamp(Math.round(point.y), Math.floor(table.depth / 2)),
  };
}

function clamp(value: number, half: number): number {
  return Math.min(Math.max(value, -half), half);
}

// req: path-draw.points
/** Adds the table point, unless it is within 5 mm of the last point or the path has 100 points. */
export function addPathPoint(draw: PathDraw, at: PlanePoint, table: Table): PathDraw {
  const point = roundedOntoTable(at, table);
  const last = draw.points.at(-1);
  const tooClose =
    last !== undefined && Math.hypot(point.x - last.x, point.y - last.y) <= MIN_POINT_GAP;
  if (tooClose || draw.points.length >= MAX_PATH_POINTS) {
    return draw;
  }
  return { ...draw, points: [...draw.points, point] };
}

// req: path-draw.points
export function removeLastPathPoint(draw: PathDraw): PathDraw {
  return draw.points.length === 0 ? draw : { ...draw, points: draw.points.slice(0, -1) };
}

// req: path-draw.finish
/** The path at the mean of its points rounded to whole mm, with its points relative to it; null under 2 points. */
export function finishPathDraw({ points }: PathDraw): FinishedPath | null {
  if (points.length < MIN_FINISHED_POINTS) {
    return null;
  }
  const mean = (axis: "x" | "y") =>
    Math.round(points.reduce((sum, point) => sum + point[axis], 0) / points.length);
  const position = { x: mean("x"), y: mean("y") };
  return {
    position,
    points: points.map(({ x, y }) => ({ x: x - position.x, y: y - position.y })),
  };
}
