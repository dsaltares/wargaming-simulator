import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import {
  distanceToLine,
  insidePolygon,
  terrainFootprint,
} from "@wargaming/core/model/terrain-footprint.ts";
import { cross, sub } from "@wargaming/core/model/vector.ts";
import { drawInteger, drawItem, type RandomSource } from "#/logic/dice-draw.ts";
import { finishPathDraw, MAX_PATH_POINTS } from "#/logic/path-draw.ts";
import { toWholeMm } from "#/logic/units.ts";
import { TRIUMPH_TERRAIN } from "./terrain.ts";
import { boxRect, type CardRect, type StreamEnd, type TerrainCard } from "./terrain-cards.ts";

/** A piece already laid, that the stream must keep clear of. */
export type Obstacle = { polygon: PlanePoint[]; bounds: CardRect };
type LaidOutStream = {
  kind: "river";
  position: Point;
  facing: 0;
  size: { type: "path"; width: number; points: Point[] };
};

const GRID_MM = 10;
export const STREAM_WIDTH_MM = toWholeMm(TRIUMPH_TERRAIN.river.width?.min ?? 1, "mu");
const HALF_WIDTH_MM = STREAM_WIDTH_MM / 2;
const ROUTE_CLEARANCE_MM = HALF_WIDTH_MM;
/** Routes cost more in some cells than others, so two streams wind differently. */
const COST_CELL_MM = 80;
const COST_LEVELS = 4;
const EPSILON = 1e-6;
const STEPS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

type Grid = { minX: number; minY: number; columns: number; rows: number; boxes: CardRect[] };

// req: tgen.layout-water
/** A stream from one of the card's sides to the other round the obstacles; null when none fits. */
export function layStream(
  card: TerrainCard,
  obstacles: readonly Obstacle[],
  random: RandomSource,
): LaidOutStream | null {
  const [from, to] = card.stream;
  const grid = streamGrid(from, to);
  const free = freeNodes(grid, obstacles);
  const starts = sideNodes(grid, from).filter((node) => free[node]);
  if (starts.length === 0) {
    return null;
  }
  const start = drawItem(starts, random);
  const previous = cheapestRoutes(grid, free, nodeCosts(grid, random), start);
  const ends = sideNodes(grid, to).filter((node) => previous[node] !== -1);
  if (ends.length === 0) {
    return null;
  }
  const end = drawItem(ends, random);
  const stream = streamPiece(thinned(routeTo(previous, end).map((node) => pointOf(grid, node))));
  return stream !== null && streamFits(stream, grid.boxes, obstacles) ? stream : null;
}

function streamGrid(from: StreamEnd, to: StreamEnd): Grid {
  const boxes = [boxRect(from.box), boxRect(to.box)];
  const minX = Math.min(...boxes.map((box) => box.minX));
  const minY = Math.min(...boxes.map((box) => box.minY));
  const maxX = Math.max(...boxes.map((box) => box.maxX));
  const maxY = Math.max(...boxes.map((box) => box.maxY));
  const columns = Math.floor((maxX - minX) / GRID_MM) + 1;
  const rows = Math.floor((maxY - minY) / GRID_MM) + 1;
  return { minX, minY, columns, rows, boxes };
}

function pointOf(grid: Grid, node: number): Point {
  return {
    x: grid.minX + (node % grid.columns) * GRID_MM,
    y: grid.minY + Math.floor(node / grid.columns) * GRID_MM,
  };
}

function inBoxes(boxes: readonly CardRect[], { x, y }: PlanePoint): boolean {
  return boxes.some(
    (box) =>
      x >= box.minX - EPSILON &&
      x <= box.maxX + EPSILON &&
      y >= box.minY - EPSILON &&
      y <= box.maxY + EPSILON,
  );
}

function freeNodes(grid: Grid, obstacles: readonly Obstacle[]): boolean[] {
  return Array.from({ length: grid.columns * grid.rows }, (_, node) => {
    const point = pointOf(grid, node);
    return inBoxes(grid.boxes, point) && obstacles.every((other) => clearOf(point, other));
  });
}

function clearOf(point: PlanePoint, { polygon, bounds }: Obstacle): boolean {
  const outsideBounds =
    point.x < bounds.minX - ROUTE_CLEARANCE_MM ||
    point.x > bounds.maxX + ROUTE_CLEARANCE_MM ||
    point.y < bounds.minY - ROUTE_CLEARANCE_MM ||
    point.y > bounds.maxY + ROUTE_CLEARANCE_MM;
  if (outsideBounds) {
    return true;
  }
  return !insidePolygon(polygon, point) && distanceToRing(polygon, point) >= ROUTE_CLEARANCE_MM;
}

function distanceToRing(polygon: readonly PlanePoint[], point: PlanePoint): number {
  return distanceToLine([...polygon, polygon[0] as PlanePoint], point);
}

/** The grid points on the end's side of its box, short of the box's corners. */
function sideNodes(grid: Grid, { box, side }: StreamEnd): number[] {
  const rect = boxRect(box);
  const along = side === "n" || side === "s";
  const fixed = { n: rect.maxY, s: rect.minY, e: rect.maxX, w: rect.minX }[side];
  const [from, to] = along ? [rect.minX, rect.maxX] : [rect.minY, rect.maxY];
  const nodes: number[] = [];
  for (let at = from + GRID_MM; at < to; at += GRID_MM) {
    const { x, y } = along ? { x: at, y: fixed } : { x: fixed, y: at };
    nodes.push(((y - grid.minY) / GRID_MM) * grid.columns + (x - grid.minX) / GRID_MM);
  }
  return nodes;
}

function nodeCosts(grid: Grid, random: RandomSource): number[] {
  const perCell = COST_CELL_MM / GRID_MM;
  const cellColumns = Math.ceil(grid.columns / perCell);
  const cellRows = Math.ceil(grid.rows / perCell);
  const cells = Array.from(
    { length: cellColumns * cellRows },
    () => 1 + drawInteger(COST_LEVELS, random),
  );
  return Array.from({ length: grid.columns * grid.rows }, (_, node) => {
    const column = Math.floor((node % grid.columns) / perCell);
    const row = Math.floor(Math.floor(node / grid.columns) / perCell);
    return cells[row * cellColumns + column] as number;
  });
}

/** Dijkstra from the start over free nodes: each node's previous on its cheapest route, or -1. */
function cheapestRoutes(
  grid: Grid,
  free: readonly boolean[],
  costs: readonly number[],
  start: number,
): number[] {
  const cost = new Array<number>(free.length).fill(Number.POSITIVE_INFINITY);
  const previous = new Array<number>(free.length).fill(-1);
  const queue = new NodeQueue();
  cost[start] = 0;
  queue.push(start, 0);
  for (let next = queue.pop(); next !== null; next = queue.pop()) {
    const [node, reached] = next;
    if (reached > (cost[node] as number)) {
      continue;
    }
    for (const neighbour of neighbours(grid, node)) {
      const [other, length] = neighbour;
      const through = reached + (length * ((costs[node] as number) + (costs[other] as number))) / 2;
      if (free[other] && through < (cost[other] as number)) {
        cost[other] = through;
        previous[other] = node;
        queue.push(other, through);
      }
    }
  }
  return previous;
}

function neighbours(grid: Grid, node: number): [number, number][] {
  const column = node % grid.columns;
  const row = Math.floor(node / grid.columns);
  return STEPS.flatMap(([dx, dy, length]): [number, number][] => {
    const x = column + dx;
    const y = row + dy;
    const inside = x >= 0 && x < grid.columns && y >= 0 && y < grid.rows;
    return inside ? [[y * grid.columns + x, length]] : [];
  });
}

/** A binary min-heap of nodes by cost. */
class NodeQueue {
  private readonly items: [number, number][] = [];

  push(node: number, cost: number): void {
    const items = this.items;
    items.push([node, cost]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((items[parent] as [number, number])[1] <= cost) {
        break;
      }
      [items[i], items[parent]] = [items[parent] as [number, number], items[i] as [number, number]];
      i = parent;
    }
  }

  pop(): [number, number] | null {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (top === undefined || last === undefined) {
      return null;
    }
    if (items.length > 0) {
      items[0] = last;
      this.sinkFromTop();
    }
    return top;
  }

  private sinkFromTop(): void {
    const items = this.items;
    let i = 0;
    for (;;) {
      const smallest = this.smallestOf(i, 2 * i + 1, 2 * i + 2);
      if (smallest === i) {
        return;
      }
      [items[i], items[smallest]] = [
        items[smallest] as [number, number],
        items[i] as [number, number],
      ];
      i = smallest;
    }
  }

  private smallestOf(...indices: number[]): number {
    const costOf = (i: number) => this.items[i]?.[1] ?? Number.POSITIVE_INFINITY;
    return indices.reduce((best, i) => (costOf(i) < costOf(best) ? i : best));
  }
}

function routeTo(previous: readonly number[], end: number): number[] {
  const route = [end];
  for (let node = previous[end] as number; node !== -1; node = previous[node] as number) {
    route.unshift(node);
  }
  return route;
}

/** The route without points in line with their neighbours, then simplified to 100 points. */
function thinned(route: readonly Point[]): Point[] {
  const corners = route.filter((point, i) => {
    const before = route[i - 1];
    const after = route[i + 1];
    return (
      before === undefined ||
      after === undefined ||
      cross(sub(point, before), sub(after, point)) !== 0
    );
  });
  let tolerance = GRID_MM / 2;
  let points = corners;
  while (points.length > MAX_PATH_POINTS) {
    points = simplified(corners, tolerance);
    tolerance *= 2;
  }
  return points;
}

/** Ramer–Douglas–Peucker: the points that keep the line within the tolerance. */
function simplified(points: readonly Point[], tolerance: number): Point[] {
  const first = points[0] as Point;
  const last = points[points.length - 1] as Point;
  let farthest = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = distanceToLine([first, last], points[i] as Point);
    if (distance > farthest) {
      farthest = distance;
      index = i;
    }
  }
  if (farthest <= tolerance) {
    return [first, last];
  }
  const head = simplified(points.slice(0, index + 1), tolerance);
  return [...head.slice(0, -1), ...simplified(points.slice(index), tolerance)];
}

function streamPiece(route: readonly Point[]): LaidOutStream | null {
  const finished = finishPathDraw({ kind: "river", width: STREAM_WIDTH_MM, points: route });
  if (finished === null) {
    return null;
  }
  const size = { type: "path" as const, width: STREAM_WIDTH_MM, points: finished.points };
  return { kind: "river", position: finished.position, facing: 0, size };
}

// req: tgen.layout-water
/** Whether the smoothed line stays in the boxes and the stream overlaps no obstacle at all. */
function streamFits(
  stream: LaidOutStream,
  boxes: readonly CardRect[],
  obstacles: readonly Obstacle[],
): boolean {
  const footprint = terrainFootprint({ id: "stream", ...stream });
  if (footprint.kind !== "path") {
    return false;
  }
  const line = footprint.line;
  return (
    line.every((point) => inBoxes(boxes, point)) &&
    obstacles.every((other) => clearOfLine(line, other))
  );
}

function clearOfLine(line: readonly PlanePoint[], { polygon, bounds }: Obstacle): boolean {
  const extent = boundsOf(line);
  const apart =
    extent.maxX + HALF_WIDTH_MM <= bounds.minX ||
    extent.minX - HALF_WIDTH_MM >= bounds.maxX ||
    extent.maxY + HALF_WIDTH_MM <= bounds.minY ||
    extent.minY - HALF_WIDTH_MM >= bounds.maxY;
  if (apart) {
    return true;
  }
  const ring = [...polygon, polygon[0] as PlanePoint];
  return (
    !insidePolygon(polygon, line[0] as PlanePoint) &&
    !linesCross(line, ring) &&
    line.every((point) => distanceToLine(ring, point) >= HALF_WIDTH_MM) &&
    polygon.every((point) => distanceToLine(line, point) >= HALF_WIDTH_MM)
  );
}

function boundsOf(points: readonly PlanePoint[]): CardRect {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

function linesCross(a: readonly PlanePoint[], b: readonly PlanePoint[]): boolean {
  for (let i = 1; i < a.length; i++) {
    for (let j = 1; j < b.length; j++) {
      const crosses = segmentsCross(
        a[i - 1] as PlanePoint,
        a[i] as PlanePoint,
        b[j - 1] as PlanePoint,
        b[j] as PlanePoint,
      );
      if (crosses) {
        return true;
      }
    }
  }
  return false;
}

function segmentsCross(p: PlanePoint, q: PlanePoint, r: PlanePoint, s: PlanePoint): boolean {
  const side = (a: PlanePoint, b: PlanePoint, c: PlanePoint) =>
    Math.sign(cross(sub(b, a), sub(c, a)));
  return side(p, q, r) !== side(p, q, s) && side(r, s, p) !== side(r, s, q);
}
